/**
 * Image-to-video (PRD §4B.2 step 3).
 *  real : fal.ai MiniMax (Hemat, 768p) or Kling (Pro, 1080p) animating the composition image
 *  mock : FFmpeg Ken-Burns (slow push-in + slight pan) from the composition image,
 *         720x1280 for Hemat / 1080x1920 for Pro, 30 fps, with simulated latency.
 * The clip is stored in the outputs bucket (so a retry never pays for it twice) and also
 * written to `tmpPath` for the following FFmpeg steps.
 */
import "server-only";
import fs from "node:fs/promises";
import { env, mockDelay } from "@/lib/env";
import { falRun, FAL_MODELS } from "@/lib/fal";
import { PROMPTS, render } from "@/lib/prompts";
import { readFile, saveFile, randomKey } from "@/lib/storage";
import { kenBurnsClip, probeDuration } from "@/lib/media/ffmpeg";
import { falVideoCostUsd, recordUsage } from "@/lib/providers";

export type VideoQuality = "hemat" | "pro";
export type ClipResult = { url: string; localPath: string; durationSec: number; provider: "fal" | "mock" | "cached" };

function absoluteUrl(url: string) {
  return url.startsWith("http") ? url : `${env.APP_URL}${url}`;
}

/** fal.ai duration enums: MiniMax Hailuo accepts "6" | "10", Kling "5" | "10". */
function falDuration(quality: VideoQuality, sec: number) {
  if (quality === "pro") return sec > 5 ? "10" : "5";
  return sec > 6 ? "10" : "6";
}

export async function renderVideoClip(opts: {
  imageUrl: string;
  motionPrompt: string;
  durationSec: number;
  quality: VideoQuality;
  tmp: (name: string) => string;
}): Promise<ClipResult> {
  const localPath = opts.tmp("clip.mp4");

  if (!env.MOCK_MODE && env.FAL_KEY) {
    const prompt = render(PROMPTS.videoMotion.template, { motionPrompt: opts.motionPrompt || "Creator smiles and presents the product" });
    const res = await falRun<{ video?: { url: string } }>(
      opts.quality === "pro" ? FAL_MODELS.videoPro : FAL_MODELS.videoHemat,
      { image_url: absoluteUrl(opts.imageUrl), prompt, duration: falDuration(opts.quality, opts.durationSec) },
      { timeoutMs: 8 * 60_000 },
    );
    if (!res.video?.url) throw new Error("fal.ai tidak mengembalikan video");
    const billedSec = Number(falDuration(opts.quality, opts.durationSec));
    recordUsage("fal", falVideoCostUsd(opts.quality, billedSec), { ref: `video ${opts.quality} ${billedSec}s`, mock: false });
    const bytes = await readFile(res.video.url);
    await fs.writeFile(localPath, bytes);
    const url = await saveFile("outputs", randomKey("mp4", "clips"), bytes, "video/mp4");
    return { url, localPath, durationSec: await probeDuration(localPath), provider: "fal" };
  }

  // MOCK: simulated model latency, then a local Ken-Burns clip
  await mockDelay(opts.quality === "pro" ? 4500 : 3000);
  recordUsage("fal", falVideoCostUsd(opts.quality, opts.durationSec), { ref: `video ${opts.quality} ${opts.durationSec}s`, mock: true });
  const imgPath = opts.tmp("composition-src.jpg");
  await fs.writeFile(imgPath, await readFile(opts.imageUrl));
  const [width, height] = opts.quality === "pro" ? [1080, 1920] : [720, 1280];
  await kenBurnsClip({ imagePath: imgPath, outPath: localPath, durationSec: opts.durationSec, width, height, fps: 30 });
  const url = await saveFile("outputs", randomKey("mp4", "clips"), await fs.readFile(localPath), "video/mp4");
  return { url, localPath, durationSec: await probeDuration(localPath), provider: "mock" };
}
