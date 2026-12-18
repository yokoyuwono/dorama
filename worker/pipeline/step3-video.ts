/** Step 3 — image-to-video clip (fal.ai MiniMax/Kling; mock = FFmpeg Ken Burns). */
import "server-only";
import fs from "node:fs/promises";
import { env, mockDelay } from "@/lib/env";
import { RetryableError } from "@/lib/queue/errors";
import { renderVideoClip, type ClipResult, type VideoQuality } from "@/lib/services/video";
import { readFile } from "@/lib/storage";
import { probeDuration } from "@/lib/media/ffmpeg";
import type { VideoScript } from "@/lib/services/gemini";
import type { PipelineCtx } from "./types";

export function qualityFor(ctx: PipelineCtx): VideoQuality {
  return ctx.job.jobType === "video_pro" || ctx.input.actionCode === "video_pro_10" ? "pro" : "hemat";
}

export async function stepVideo(ctx: PipelineCtx, script: VideoScript, compositionUrl: string): Promise<ClipResult> {
  // MOCK_MODE demo of "1x auto-retry → failed → auto-refund" (PRD §4B.3)
  if (env.MOCK_MODE && ctx.input.simulateFailure) {
    await mockDelay(2500);
    if (ctx.job.retryCount === 0) throw new RetryableError("fal.ai timeout (simulasi)");
    throw new Error("Render video gagal permanen (simulasi)");
  }

  // A retry reuses the clip from the previous attempt (never pay fal.ai twice).
  const prev = ctx.intermediate.clipUrl;
  if (typeof prev === "string" && prev) {
    try {
      const localPath = ctx.tmp("clip.mp4");
      await fs.writeFile(localPath, await readFile(prev));
      return { url: prev, localPath, durationSec: await probeDuration(localPath), provider: "cached" };
    } catch {
      /* fall through and render again */
    }
  }

  const clip = await renderVideoClip({
    imageUrl: compositionUrl,
    motionPrompt: script.video_motion_prompt,
    durationSec: ctx.input.durationSec ?? 10,
    quality: qualityFor(ctx),
    tmp: ctx.tmp,
  });
  ctx.persistIntermediate({ clipUrl: clip.url });
  return clip;
}
