/**
 * Thin FFmpeg / ffprobe wrappers for the render worker (PRD §4B.2 step 3–5).
 * Every process is spawned with an argument array (never through a shell), stderr is captured
 * for error messages and each call has a hard timeout.
 */
import "server-only";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const FFMPEG_BIN = process.env.FFMPEG_PATH || "ffmpeg";
export const FFPROBE_BIN = process.env.FFPROBE_PATH || "ffprobe";

export type ProcResult = { stdout: string; stderr: string };

/** Run a binary with args; rejects with the tail of stderr on non-zero exit / timeout. */
export function runProcess(bin: string, args: string[], opts: { timeoutMs?: number; cwd?: string } = {}): Promise<ProcResult> {
  const timeoutMs = opts.timeoutMs ?? 120_000;
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd: opts.cwd, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let killed = false;
    const timer = setTimeout(() => {
      killed = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.stdout.on("data", (d: Buffer) => {
      stdout += d.toString();
      if (stdout.length > 1_000_000) stdout = stdout.slice(-500_000);
    });
    child.stderr.on("data", (d: Buffer) => {
      stderr += d.toString();
      if (stderr.length > 200_000) stderr = stderr.slice(-100_000);
    });
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(`${path.basename(bin)} tidak bisa dijalankan: ${e.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (killed) return reject(new Error(`${path.basename(bin)} timeout setelah ${Math.round(timeoutMs / 1000)} detik`));
      if (code !== 0) {
        const tail = stderr.trim().split("\n").slice(-6).join(" | ");
        return reject(new Error(`${path.basename(bin)} gagal (exit ${code}): ${tail || "tanpa pesan"}`));
      }
      resolve({ stdout, stderr });
    });
  });
}

/** ffmpeg with sane defaults (overwrite, quiet, no stdin). */
export function ffmpeg(args: string[], timeoutMs = 180_000) {
  return runProcess(FFMPEG_BIN, ["-hide_banner", "-nostdin", "-y", "-loglevel", "error", ...args], { timeoutMs });
}

/** Duration of a media file in seconds (ffprobe). */
export async function probeDuration(file: string): Promise<number> {
  const { stdout } = await runProcess(
    FFPROBE_BIN,
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", file],
    { timeoutMs: 30_000 },
  );
  const d = Number.parseFloat(stdout.trim());
  if (!Number.isFinite(d) || d <= 0) throw new Error(`ffprobe: durasi tidak valid untuk ${path.basename(file)}`);
  return d;
}

/** Width/height of the first video stream. */
export async function probeVideoSize(file: string): Promise<{ width: number; height: number }> {
  const { stdout } = await runProcess(
    FFPROBE_BIN,
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", file],
    { timeoutMs: 30_000 },
  );
  const [w, h] = stdout.trim().split("x").map(Number);
  return { width: w || 0, height: h || 0 };
}

const binCache = new Map<string, boolean>();
/** True when `bin` can be executed (cached per process). */
export function hasBinary(bin: string): boolean {
  if (binCache.has(bin)) return binCache.get(bin)!;
  const r = spawnSync(bin, ["--version"], { stdio: "ignore", timeout: 5000 });
  const ok = !r.error;
  binCache.set(bin, ok);
  return ok;
}

/** Escape a filesystem path for use inside a quoted FFmpeg filter argument (ass='...'). */
export function escapeFilterPath(p: string) {
  return p.replace(/\\/g, "/").replace(/([:'\[\],;=])/g, "\\$1");
}

/** Create a private temp dir; call the returned cleanup when done (never throws). */
export async function makeTempDir(prefix = "kilat-") {
  const dir = await fs.mkdtemp(path.join(/*turbopackIgnore: true*/ os.tmpdir(), prefix));
  return {
    dir,
    file: (name: string) => path.join(dir, name),
    cleanup: () => fs.rm(dir, { recursive: true, force: true }).catch(() => undefined),
  };
}

/**
 * Mock image-to-video: slow Ken-Burns push-in with a slight diagonal pan from a still image.
 * The source is upscaled 2x first so zoompan's integer rounding does not cause visible jitter.
 */
export async function kenBurnsClip(opts: {
  imagePath: string;
  outPath: string;
  durationSec: number;
  width: number;
  height: number;
  fps?: number;
}) {
  const fps = opts.fps ?? 30;
  const frames = Math.max(1, Math.round(opts.durationSec * fps));
  const W = opts.width;
  const H = opts.height;
  const zoomEnd = 1.14;
  const step = ((zoomEnd - 1) / frames).toFixed(6);
  // push in towards a point slightly right of / below centre (where the product sits in the composition)
  const filter = [
    `scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase`,
    `crop=${W * 2}:${H * 2}`,
    `zoompan=z='min(zoom+${step},${zoomEnd})':x='(iw-iw/zoom)*(0.5+0.12*on/${frames})':y='(ih-ih/zoom)*(0.5+0.08*on/${frames})':d=${frames}:s=${W}x${H}:fps=${fps}`,
    "format=yuv420p",
  ].join(",");
  await ffmpeg(
    [
      "-i", opts.imagePath,
      "-vf", filter,
      "-frames:v", String(frames),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
      "-pix_fmt", "yuv420p", "-movflags", "+faststart",
      opts.outPath,
    ],
    240_000,
  );
}

/** Final export: 1080x1920 H.264/AAC MP4 (yuv420p, +faststart) with burned-in ASS subtitles. */
export async function composeFinalVideo(opts: {
  clipPath: string;
  clipDurationSec: number;
  voicePath: string;
  backsoundPath: string | null;
  backsoundDb: number;
  assPath: string;
  outPath: string;
  durationSec: number;
  width?: number;
  height?: number;
}) {
  const W = opts.width ?? 1080;
  const H = opts.height ?? 1920;
  const D = opts.durationSec.toFixed(3);
  const ratio = opts.durationSec / Math.max(0.1, opts.clipDurationSec);
  // A clip that is a bit too short is slowed down slightly (smooth); a much shorter clip is looped.
  const stretch = ratio > 1 && ratio <= 1.6;
  const loop = ratio > 1.6;

  const inputs: string[] = [];
  if (loop) inputs.push("-stream_loop", "-1");
  inputs.push("-i", opts.clipPath, "-i", opts.voicePath);
  if (opts.backsoundPath) inputs.push("-stream_loop", "-1", "-i", opts.backsoundPath);

  const src = await probeVideoSize(opts.clipPath).catch(() => ({ width: 0, height: 0 }));
  const isVertical = src.width > 0 && Math.abs(src.width / src.height - W / H) < 0.01;
  const pre = `[0:v]${stretch ? `setpts=${ratio.toFixed(4)}*PTS,` : ""}fps=30`;
  const subs = `setsar=1,ass='${escapeFilterPath(opts.assPath)}',format=yuv420p[v]`;
  const video = isVertical
    ? [`${pre},scale=${W}:${H}:flags=lanczos,${subs}`]
    : [
        // non-9:16 clips: fit inside the frame over a blurred fill of themselves (no black bars)
        `${pre},split[vbg][vfg]`,
        `[vbg]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=24:2[bg]`,
        `[vfg]scale=${W}:${H}:force_original_aspect_ratio=decrease[fg]`,
        `[bg][fg]overlay=(W-w)/2:(H-h)/2,${subs}`,
      ];
  const audio = opts.backsoundPath
    ? [
        `[1:a]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur=${D}[vo]`,
        `[2:a]aresample=44100,aformat=channel_layouts=stereo,volume=${opts.backsoundDb}dB,atrim=0:${D},afade=t=in:d=0.6,afade=t=out:st=${Math.max(0, opts.durationSec - 1.2).toFixed(3)}:d=1.2[bgm]`,
        `[vo][bgm]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]`,
      ]
    : [`[1:a]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur=${D},alimiter=limit=0.95[a]`];

  await ffmpeg(
    [
      ...inputs,
      "-filter_complex", [...video, ...audio].join(";"),
      "-map", "[v]", "-map", "[a]",
      "-t", D,
      "-r", "30",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-profile:v", "high", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "128k", "-ar", "44100",
      "-movflags", "+faststart",
      opts.outPath,
    ],
    480_000,
  );
}

/** Grab one frame as a JPG poster. */
export async function extractPoster(videoPath: string, outPath: string, atSec = 1) {
  await ffmpeg(["-ss", atSec.toFixed(2), "-i", videoPath, "-frames:v", "1", "-q:v", "3", outPath], 60_000);
}
