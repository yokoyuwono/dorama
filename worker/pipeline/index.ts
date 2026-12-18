/**
 * Render pipeline (PRD §4B.2) — called by lib/queue/runner.ts for one attempt of a job.
 *  1 Skrip AI → 2 Foto Komposisi → 3 Render Video → 4 Audio & Subtitle → 5 FFmpeg stitch
 * Progress stages (UI): 0 Skrip AI · 1 Foto Komposisi · 2 Render Video · 3 Audio & Subtitle.
 * Throws RetryableError for transient failures (runner retries once); any other error fails the
 * job and the runner refunds the credits automatically.
 */
import "server-only";
import type { RenderJob } from "@/lib/db/schema";
import type { RenderInput } from "@/lib/render-jobs";
import { saveJobFields, setProgress } from "@/lib/queue/progress";
import { makeTempDir } from "@/lib/media/ffmpeg";
import { stepScript } from "./step1-script";
import { finalizeImageAd, stepImage } from "./step2-image";
import { stepVideo } from "./step3-video";
import { stepAudio } from "./step4-audio";
import { stepStitch } from "./step5-ffmpeg";
import type { PipelineCtx } from "./types";

export type PipelineResult = {
  outputUrls: Record<string, unknown>;
  scriptOutput?: Record<string, unknown>;
};

export async function runPipeline(job: RenderJob): Promise<PipelineResult> {
  const input = job.inputData as unknown as RenderInput;
  if (!input?.productImageUrl && !input?.cleanImageUrl) throw new Error("Input job tidak lengkap: foto produk tidak ditemukan");

  const tmpDir = await makeTempDir(`kilat-${job.id.slice(0, 8)}-`);
  const intermediate: Record<string, unknown> = { ...(job.outputUrls ?? {}) };
  const ctx: PipelineCtx = {
    job,
    input,
    tmp: tmpDir.file,
    intermediate,
    persistIntermediate: (patch) => {
      Object.assign(intermediate, patch);
      saveJobFields(job.id, { outputUrls: { ...intermediate } });
    },
  };

  try {
    setProgress(job.id, 0, "Menulis skrip AI");
    const script = await stepScript(ctx);
    const scriptOutput = script as unknown as Record<string, unknown>;

    setProgress(job.id, 1, "Menyiapkan foto komposisi");
    const compositionUrl = await stepImage(ctx, script);

    if (job.jobType === "image_pack" || input.actionCode === "image_ad") {
      const imageUrl = await finalizeImageAd(compositionUrl, script.hook_text);
      return {
        scriptOutput,
        outputUrls: { imageUrl, posterUrl: imageUrl, compositionUrl, caption: script.caption, hashtags: script.hashtags },
      };
    }

    setProgress(job.id, 2, "Menganimasikan video");
    const clip = await stepVideo(ctx, script, compositionUrl);

    setProgress(job.id, 3, "Voiceover & subtitle");
    const audio = await stepAudio(ctx, script);

    setProgress(job.id, 3, "Menggabungkan MP4 final");
    const final = await stepStitch(ctx, script, clip, audio);

    return {
      scriptOutput,
      outputUrls: {
        videoUrl: final.videoUrl,
        posterUrl: final.posterUrl,
        imageUrl: compositionUrl,
        compositionUrl,
        clipUrl: clip.url,
        srtUrl: audio.srtUrl,
        caption: script.caption,
        hashtags: script.hashtags,
        durationSec: final.durationSec,
        voiceProvider: audio.voice.provider,
      },
    };
  } finally {
    await tmpDir.cleanup();
  }
}
