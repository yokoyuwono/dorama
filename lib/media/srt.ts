/**
 * Subtitle generation (PRD §4B.2 step 4): split the voiceover into short cues
 * (≤ prompts.subtitles.maxWordsPerCue words), time them proportionally across the
 * real audio duration, and export .srt (download) + .ass (burned in by FFmpeg/libass).
 */
export type Cue = { start: number; end: number; text: string };

/** Font available in the Docker image (fonts-dejavu-core) and on most Linux hosts. */
export const SUBTITLE_FONT = process.env.SUBTITLE_FONT || "DejaVu Sans";

/**
 * Split `text` into cues of at most `maxWords` words. Cue durations are weighted by
 * character length (+ a pause bonus after punctuation) so long words stay on screen longer.
 */
export function buildCues(text: string, durationSec: number, maxWords = 4, opts: { leadIn?: number; tail?: number } = {}): Cue[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length || durationSec <= 0) return [];

  // group into chunks, breaking early at sentence punctuation so cues read naturally
  const chunks: string[][] = [];
  let cur: string[] = [];
  for (const w of words) {
    cur.push(w);
    if (cur.length >= maxWords || /[.!?…]$/.test(w)) {
      chunks.push(cur);
      cur = [];
    }
  }
  if (cur.length) chunks.push(cur);

  const weight = (chunk: string[]) =>
    chunk.reduce((s, w) => s + w.replace(/[^\p{L}\p{N}]/gu, "").length + 1.5 + (/[.,!?…;:]$/.test(w) ? 2.5 : 0), 0);
  const weights = chunks.map(weight);
  const total = weights.reduce((a, b) => a + b, 0);

  const leadIn = opts.leadIn ?? 0;
  const span = Math.max(0.1, durationSec - leadIn - (opts.tail ?? 0));
  const cues: Cue[] = [];
  let t = leadIn;
  chunks.forEach((chunk, i) => {
    const d = (weights[i] / total) * span;
    cues.push({ start: t, end: t + d, text: chunk.join(" ") });
    t += d;
  });
  return cues;
}

function srtTime(sec: number) {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const r = ms % 1000;
  const p = (n: number, l = 2) => String(n).padStart(l, "0");
  return `${p(h)}:${p(m)}:${p(s)},${p(r, 3)}`;
}

export function toSrt(cues: Cue[]) {
  return cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join("\n");
}

function assTime(sec: number) {
  const cs = Math.max(0, Math.round(sec * 100));
  const h = Math.floor(cs / 360_000);
  const m = Math.floor((cs % 360_000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const r = cs % 100;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${h}:${p(m)}:${p(s)}.${p(r)}`;
}

function assEscape(text: string) {
  return text.replace(/\\/g, "/").replace(/[{}]/g, "").replace(/\r?\n/g, "\\N");
}

/**
 * TikTok-style ASS: big bold white words with a thick black outline in the lower third,
 * plus the hook in a neon-lime box near the top for the first ~2.5 s.
 */
export function toAss(opts: { cues: Cue[]; hook?: string | null; hookDurationSec?: number; width?: number; height?: number; font?: string }) {
  const W = opts.width ?? 1080;
  const H = opts.height ?? 1920;
  const font = opts.font ?? SUBTITLE_FONT;
  // ASS colours are &HAABBGGRR
  const white = "&H00FFFFFF";
  const black = "&H00000000";
  const ink = "&H002A170F"; // #0F172A
  const lime = "&H0000FF9E"; // #9EFF00
  const subSize = Math.round(H * 0.043); // ~82px @1920
  const hookSize = Math.round(H * 0.031); // ~60px
  const lines = [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${W}`,
    `PlayResY: ${H}`,
    "WrapStyle: 0",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Sub,${font},${subSize},${white},${white},${black},&H64000000,-1,0,0,0,100,100,0,0,1,${Math.round(subSize * 0.09)},${Math.round(subSize * 0.03)},2,90,90,${Math.round(H * 0.25)},1`,
    `Style: Hook,${font},${hookSize},${ink},${ink},${lime},${lime},-1,0,0,0,100,100,0,0,3,${Math.round(hookSize * 0.32)},0,8,110,110,${Math.round(H * 0.11)},1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  const hook = opts.hook?.trim();
  if (hook) {
    const d = opts.hookDurationSec ?? 2.5;
    lines.push(`Dialogue: 1,${assTime(0)},${assTime(d)},Hook,,0,0,0,,{\\fad(120,220)}${assEscape(hook)}`);
  }
  for (const c of opts.cues) {
    lines.push(`Dialogue: 0,${assTime(c.start)},${assTime(c.end)},Sub,,0,0,0,,{\\fad(40,40)}${assEscape(c.text)}`);
  }
  return lines.join("\n") + "\n";
}
