/**
 * Indonesian voiceover (PRD §4B.2 step 4).
 *  real : ElevenLabs text-to-speech (eleven_multilingual_v2, mp3 44.1 kHz)
 *  mock : espeak-ng Indonesian voice (`-v id`) when installed, else a silent track whose length
 *         matches the expected speaking time (words / speakingRateWordsPerSec).
 * The actual duration is always measured with ffprobe.
 */
import "server-only";
import fs from "node:fs/promises";
import { env, mockDelay } from "@/lib/env";
import { PROMPTS } from "@/lib/prompts";
import { RetryableError } from "@/lib/queue/errors";
import { hasBinary, probeDuration, runProcess } from "@/lib/media/ffmpeg";
import { silentMp3, wavToMp3 } from "@/lib/media/audio";
import { recordUsage } from "@/lib/providers";

export type VoiceoverResult = { path: string; durationSec: number; provider: "elevenlabs" | "espeak-ng" | "silent" };

const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM";
const ESPEAK_BIN = process.env.ESPEAK_PATH || "espeak-ng";

export function estimateSpeechSec(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.5, words / PROMPTS.tts.speakingRateWordsPerSec);
}

async function elevenLabs(text: string, outPath: string) {
  const voiceId = process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID;
  let res: Response;
  try {
    res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        language_code: "id",
        voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true },
      }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (e) {
    throw new RetryableError("ElevenLabs network error / timeout", e);
  }
  if (res.status >= 500 || res.status === 429) throw new RetryableError(`ElevenLabs ${res.status}`);
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 300)}`);
  await fs.writeFile(outPath, Buffer.from(await res.arrayBuffer()));
}

async function espeak(text: string, outPath: string, tmp: (n: string) => string) {
  const txt = tmp("vo.txt");
  const wav = tmp("vo.wav");
  await fs.writeFile(txt, text, "utf8");
  // ~185 wpm (espeak words are long in Indonesian), slightly higher pitch; text is passed via file (no shell, no arg-length limits)
  await runProcess(ESPEAK_BIN, ["-v", "id", "-s", "185", "-p", "55", "-g", "2", "-w", wav, "-f", txt], { timeoutMs: 60_000 });
  await wavToMp3(wav, outPath);
}

export async function synthesizeVoiceover(text: string, tmp: (name: string) => string): Promise<VoiceoverResult> {
  const out = tmp("voiceover.mp3");
  if (!env.MOCK_MODE && env.ELEVENLABS_API_KEY) {
    await elevenLabs(text, out);
    recordUsage("elevenlabs", text.length, { ref: "voice-over", mock: false });
    return { path: out, durationSec: await probeDuration(out), provider: "elevenlabs" };
  }

  await mockDelay(1200);
  recordUsage("elevenlabs", text.length, { ref: "voice-over", mock: true });
  if (hasBinary(ESPEAK_BIN)) {
    try {
      await espeak(text, out, tmp);
      return { path: out, durationSec: await probeDuration(out), provider: "espeak-ng" };
    } catch (e) {
      console.warn("[tts] espeak-ng failed, falling back to silent track:", e instanceof Error ? e.message : e);
    }
  }
  await silentMp3(out, estimateSpeechSec(text));
  return { path: out, durationSec: await probeDuration(out), provider: "silent" };
}
