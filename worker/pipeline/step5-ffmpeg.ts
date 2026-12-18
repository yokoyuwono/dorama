/**
 * Step 5 — FFmpeg stitch: 9:16 1080x1920 video (looped/stretched to the voiceover length,
 * at least durationSec) + voiceover + backsound (prompts.audio.backsoundDb) + burned-in
 * TikTok-style subtitles + hook overlay for the first ~2.5 s. Also exports a JPG poster.
 */
import "server-only";
import fs from "node:fs/promises";
import { PROMPTS } from "@/lib/prompts";
import { composeFinalVideo, extractPoster, probeDuration } from "@/lib/media/ffmpeg";
import { ensureBacksound } from "@/lib/media/audio";
import { toAss } from "@/lib/media/srt";
import { saveFile, randomKey } from "@/lib/storage";
import type { ClipResult } from "@/lib/services/video";
import type { VideoScript } from "@/lib/services/gemini";
import type { AudioResult } from "./step4-audio";
import type { PipelineCtx } from "./types";

export type FinalVideo = { videoUrl: string; posterUrl: string; durationSec: number };

export async function stepStitch(ctx: PipelineCtx, script: VideoScript, clip: ClipResult, audio: AudioResult): Promise<FinalVideo> {
  const target = ctx.input.durationSec ?? 10;
  const durationSec = Math.round(Math.max(target, audio.voice.durationSec + 0.6) * 100) / 100;

  const assPath = ctx.tmp("subs.ass");
  await fs.writeFile(
    assPath,
    toAss({ cues: audio.cues, hook: script.hook_text, hookDurationSec: Math.min(2.5, durationSec) }),
    "utf8",
  );

  const outPath = ctx.tmp("final.mp4");
  await composeFinalVideo({
    clipPath: clip.localPath,
    clipDurationSec: clip.durationSec,
    voicePath: audio.voice.path,
    backsoundPath: await ensureBacksound(),
    backsoundDb: PROMPTS.audio.backsoundDb,
    assPath,
    outPath,
    durationSec,
  });

  const posterPath = ctx.tmp("poster.jpg");
  await extractPoster(outPath, posterPath, Math.min(1, durationSec / 3));

  const realDuration = await probeDuration(outPath);
  const videoUrl = await saveFile("outputs", randomKey("mp4", "videos"), await fs.readFile(outPath), "video/mp4");
  const posterUrl = await saveFile("outputs", randomKey("jpg", "posters"), await fs.readFile(posterPath), "image/jpeg");
  return { videoUrl, posterUrl, durationSec: Math.round(realDuration * 10) / 10 };
}
