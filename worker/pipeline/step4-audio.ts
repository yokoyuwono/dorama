/** Step 4 — TTS voiceover (.mp3) + real duration via ffprobe + .srt (≤ maxWordsPerCue words/cue). */
import "server-only";
import { PROMPTS } from "@/lib/prompts";
import { synthesizeVoiceover, type VoiceoverResult } from "@/lib/services/tts";
import { buildCues, toSrt, type Cue } from "@/lib/media/srt";
import { saveFile, randomKey } from "@/lib/storage";
import type { VideoScript } from "@/lib/services/gemini";
import type { PipelineCtx } from "./types";

export type AudioResult = { voice: VoiceoverResult; cues: Cue[]; srtUrl: string };

export async function stepAudio(ctx: PipelineCtx, script: VideoScript): Promise<AudioResult> {
  const voice = await synthesizeVoiceover(script.voiceover_script, ctx.tmp);
  const cues = buildCues(script.voiceover_script, voice.durationSec, PROMPTS.subtitles.maxWordsPerCue, { tail: 0.15 });
  const srtUrl = await saveFile("outputs", randomKey("srt", "subtitles"), Buffer.from(toSrt(cues), "utf8"), "application/x-subrip");
  return { voice, cues, srtUrl };
}
