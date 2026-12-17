/**
 * Audio helpers for the render worker: the cached ambient backsound, silent fallback tracks
 * and WAV → MP3 conversion. The backsound is a runtime cache read by filesystem path only
 * (never served by URL).
 */
import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { ffmpeg } from "./ffmpeg";

const SAMPLES_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "public", "samples");
export const BACKSOUND_PATH = path.join(SAMPLES_DIR, "backsound.mp3");

async function exists(p: string) {
  try {
    const st = await fs.stat(p);
    return st.size > 0;
  } catch {
    return false;
  }
}

let pending: Promise<string | null> | null = null;

/**
 * Soft ambient pad (Cmaj7-ish chord with slow tremolo + a whisper of pink noise), generated once
 * with FFmpeg lavfi sources and cached in public/samples/backsound.mp3. Returns null if it cannot
 * be generated — the render then continues with voiceover only.
 */
export function ensureBacksound(): Promise<string | null> {
  if (!pending) {
    pending = (async () => {
      if (await exists(BACKSOUND_PATH)) return BACKSOUND_PATH;
      await fs.mkdir(SAMPLES_DIR, { recursive: true });
      const tmp = `${BACKSOUND_PATH}.${process.pid}.tmp.mp3`;
      const tones = [130.81, 164.81, 196.0, 246.94, 329.63]
        .map((f, i) => `${(0.16 - i * 0.02).toFixed(2)}*sin(2*PI*${f}*t)*(0.65+0.35*sin(2*PI*${(0.07 + i * 0.03).toFixed(2)}*t))`)
        .join("+");
      try {
        await ffmpeg(
          [
            "-f", "lavfi", "-i", `aevalsrc='${tones}':s=44100:d=40`,
            "-f", "lavfi", "-i", "anoisesrc=color=pink:amplitude=0.02:d=40:r=44100",
            "-filter_complex",
            "[0:a][1:a]amix=inputs=2:normalize=0,lowpass=f=1800,aecho=0.8:0.7:60:0.3,afade=t=in:d=2,afade=t=out:st=37:d=3,loudnorm=I=-16:TP=-2,aformat=channel_layouts=stereo[a]",
            "-map", "[a]", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "128k",
            tmp,
          ],
          60_000,
        );
        await fs.rename(tmp, BACKSOUND_PATH);
        return BACKSOUND_PATH;
      } catch (e) {
        console.warn("[audio] backsound generation failed, continuing without music:", e instanceof Error ? e.message : e);
        await fs.rm(tmp, { force: true }).catch(() => undefined);
        return null;
      } finally {
        pending = null;
      }
    })();
  }
  return pending;
}

/** Silent MP3 of `seconds` length (TTS fallback). */
export async function silentMp3(outPath: string, seconds: number) {
  await ffmpeg(
    ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", seconds.toFixed(3), "-c:a", "libmp3lame", "-b:a", "64k", outPath],
    30_000,
  );
}

/** WAV (e.g. espeak-ng output) → 44.1 kHz MP3, trimming leading silence and levelling loudness. */
export async function wavToMp3(wavPath: string, outPath: string) {
  await ffmpeg(
    [
      "-i", wavPath,
      "-af", "silenceremove=start_periods=1:start_threshold=-50dB,highpass=f=80,loudnorm=I=-15:TP=-1.5,aresample=44100",
      "-c:a", "libmp3lame", "-b:a", "128k", outPath,
    ],
    60_000,
  );
}
