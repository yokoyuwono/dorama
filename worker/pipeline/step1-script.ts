/** Step 1 — Gemini JSON script (hook, voiceover, scene & motion prompts, caption, hashtags). */
import "server-only";
import { env } from "@/lib/env";
import { generateVideoScript, type VideoScript } from "@/lib/services/gemini";
import { PROMPTS, sanitizeAdCopy } from "@/lib/prompts";
import { saveJobFields } from "@/lib/queue/progress";
import type { PipelineCtx } from "./types";

/** Opening line used when the job has no chosen hook (autopilot / CLI) and the model returns none. */
export function defaultHook(style: string, productName: string) {
  const p = productName.trim().split(/\s+/).slice(0, 5).join(" ") || "produk ini";
  switch (style) {
    case "review_jujur":
      return `Jujur, aku nggak nyangka ${p} sebagus ini.`;
    case "problem_solution":
      return `Capek sama masalah yang itu-itu terus? Coba ${p}.`;
    default:
      return `Stop scroll! ${p} ini lagi viral banget.`;
  }
}

const CTA = "Cek keranjang kuning sekarang!";

/**
 * Word-budget truncation can cut the voiceover mid-sentence ("…lebih cerah dalam").
 * Cut back to the last full sentence and make sure it ends with a call to action.
 */
export function tidyVoiceover(text: string, durationSec: number) {
  let t = text.replace(/\s+/g, " ").trim();
  if (!t) return t;
  if (!/[.!?…]$/.test(t)) {
    const lastEnd = Math.max(t.lastIndexOf(". "), t.lastIndexOf("! "), t.lastIndexOf("? "), t.lastIndexOf("… "));
    const lastComma = t.lastIndexOf(", ");
    // prefer the last full sentence unless that would drop too much of the script, then the last clause
    if (lastEnd > 0 && lastEnd + 1 >= t.length * 0.6) t = t.slice(0, lastEnd + 1);
    else if (lastComma > 0 && lastComma > lastEnd) t = `${t.slice(0, lastComma)}.`;
    else if (lastEnd > 0) t = t.slice(0, lastEnd + 1);
    else t = `${t.replace(/[,;:\s]+$/, "")}.`;
  }
  const budget = Math.round(durationSec * PROMPTS.tts.speakingRateWordsPerSec) + 4;
  const words = t.split(" ").length;
  if (!/keranjang|checkout|klik|beli|order/i.test(t) && words + 4 <= budget) t = `${t} ${CTA}`;
  return t;
}

function isScript(v: unknown): v is VideoScript {
  return Boolean(v && typeof v === "object" && typeof (v as VideoScript).voiceover_script === "string" && (v as VideoScript).voiceover_script.length > 0);
}

export async function stepScript(ctx: PipelineCtx): Promise<VideoScript> {
  // A retry reuses the script written by the previous attempt.
  if (isScript(ctx.job.scriptOutput)) return ctx.job.scriptOutput;

  const { input } = ctx;
  const chosenHook = (input.hook ?? "").trim();
  const usesRealModel = !env.MOCK_MODE && Boolean(env.GEMINI_API_KEY);
  const fallbackHook = defaultHook(input.style, input.productName);

  const script = await generateVideoScript({
    productName: input.productName,
    benefits: input.benefits,
    audience: input.audience,
    style: input.style,
    // the real model writes its own hook when none was chosen; the mock needs a concrete line
    hook: chosenHook || (usesRealModel ? "" : fallbackHook),
    durationSec: input.durationSec ?? 10,
  });

  const hook = sanitizeAdCopy(script.hook_text?.trim() || chosenHook || fallbackHook);
  let voiceover = tidyVoiceover(sanitizeAdCopy(script.voiceover_script?.trim() || ""), input.durationSec ?? 10);
  if (!voiceover) voiceover = `${hook} ${input.productName}. Cek keranjang kuning sekarang!`;
  const normalized: VideoScript = {
    hook_text: hook,
    voiceover_script: voiceover,
    scene_1_image_prompt: script.scene_1_image_prompt || `Indonesian UGC creator holding ${input.productName}`,
    video_motion_prompt: script.video_motion_prompt || "Creator smiles and slowly raises the product toward the camera",
    caption: script.caption || `${hook} ${input.productName}`,
    hashtags: (script.hashtags ?? []).map((h) => (h.startsWith("#") ? h : `#${h}`)).slice(0, 8),
  };
  saveJobFields(ctx.job.id, { scriptOutput: normalized });
  return normalized;
}
