/**
 * Google Gemini Flash-Lite — hooks (Free Preview) and the JSON video script (worker step 1).
 * MOCK_MODE: deterministic Indonesian copy built from the form inputs, with simulated latency.
 */
import "server-only";
import { env, mockDelay } from "@/lib/env";
import { PROMPTS, getStyle, render, sanitizeAdCopy } from "@/lib/prompts";
import { RetryableError } from "@/lib/queue/errors";
import { PROVIDERS, geminiCostUsd, recordUsage } from "@/lib/providers";

export type ProductBrief = {
  productName: string;
  benefits: string;
  audience: string;
  style: string;
};

export type Hook = { text: string; angle: string };
export type PreviewCopy = { hooks: Hook[]; imagePrompt: string };

export type VideoScript = {
  hook_text: string;
  voiceover_script: string;
  scene_1_image_prompt: string;
  video_motion_prompt: string;
  caption: string;
  hashtags: string[];
};

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash-lite";

async function callGemini(system: string, user: string, ref: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${env.GEMINI_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.9 },
      }),
    });
  } catch (e) {
    throw new RetryableError("Gemini network error", e);
  }
  if (res.status >= 500 || res.status === 429) throw new RetryableError(`Gemini ${res.status}`);
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
  };
  const u = data.usageMetadata ?? {};
  recordUsage("gemini", geminiCostUsd(u.promptTokenCount ?? 0, (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0)), { ref, mock: false });
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
  return JSON.parse(text);
}

function recordMockGemini(ref: string) {
  const t = PROVIDERS.gemini.mockTokens;
  recordUsage("gemini", geminiCostUsd(t.input, t.output), { ref, mock: true });
}

function short(s: string, n = 60) {
  const t = s.trim().replace(/\s+/g, " ");
  const cut = t.length > n ? t.slice(0, n).replace(/[,\s]+\S*$/, "") : t;
  return cut.replace(/[\s,&+/-]+$/, "");
}

function mockHooks(b: ProductBrief): Hook[] {
  const p = short(b.productName, 40) || "produk ini";
  const k = short(b.benefits, 60) || "hasilnya kelihatan";
  const a = short(b.audience, 40) || "kamu";
  const byStyle: Record<string, Hook[]> = {
    racun_shopee: [
      { text: `Stop scroll! ${p} ini lagi viral dan aku ngerti kenapa…`, angle: "FOMO / viral" },
      { text: `Keranjang kuning paling worth it bulan ini: ${p}!`, angle: "Racun checkout" },
      { text: `Buat ${a}, ini racun yang beneran kepake tiap hari.`, angle: "Audiens spesifik" },
      { text: `Harga segini tapi ${k}? Langsung checkout sebelum habis!`, angle: "Value for money" },
      { text: `3 alasan ${p} wajib masuk keranjangmu hari ini 👇`, angle: "Listicle" },
    ],
    review_jujur: [
      { text: `Jujur, awalnya aku skeptis sama ${p}. Ternyata…`, angle: "Skeptis → percaya" },
      { text: `Udah 2 minggu pakai ${p}, ini review tanpa endorse.`, angle: "Pengalaman pribadi" },
      { text: `Yang aku suka dari ${p}: ${k}.`, angle: "Benefit utama" },
      { text: `Buat ${a} yang masih ragu, tonton ini dulu sampai habis.`, angle: "Atasi keraguan" },
      { text: `Plus minus ${p} setelah aku coba sendiri — no filter.`, angle: "Review berimbang" },
    ],
    problem_solution: [
      { text: `Capek sama masalah yang itu-itu terus? Coba ${p}.`, angle: "Masalah umum" },
      { text: `${a} pasti relate: udah coba macem-macem tapi belum nemu yang cocok.`, angle: "Empati audiens" },
      { text: `Ini solusi simpel yang bikin ${k}.`, angle: "Solusi langsung" },
      { text: `Sebelum vs sesudah pakai ${p} — bedanya kerasa banget.`, angle: "Before-after" },
      { text: `Kalau kamu sering ngalamin ini, ${p} jawabannya.`, angle: "Call-out" },
    ],
  };
  return (byStyle[b.style] ?? byStyle.racun_shopee).map((h) => ({ ...h, text: sanitizeAdCopy(h.text) }));
}

export async function generatePreviewCopy(b: ProductBrief): Promise<PreviewCopy> {
  const style = getStyle(b.style);
  if (env.MOCK_MODE || !env.GEMINI_API_KEY) {
    await mockDelay(1200);
    recordMockGemini("preview");
    return {
      hooks: mockHooks(b),
      imagePrompt: `Young Indonesian creator holding ${b.productName}, ${style.label} UGC vibe, bright natural light`,
    };
  }
  const vars = { ...b, styleLabel: style.label, styleDescription: style.description, bannedWords: PROMPTS.bannedWords.join(", ") };
  const out = (await callGemini(render(PROMPTS.previewHooks.system, vars), render(PROMPTS.previewHooks.user, vars), "preview")) as {
    hooks?: Hook[];
    image_prompt?: string;
  };
  return {
    hooks: (out.hooks ?? []).slice(0, 5).map((h) => ({ text: sanitizeAdCopy(h.text), angle: h.angle ?? "" })),
    imagePrompt: out.image_prompt ?? "",
  };
}

export async function generateVideoScript(b: ProductBrief & { hook: string; durationSec: number }): Promise<VideoScript> {
  const style = getStyle(b.style);
  const maxWords = Math.round(b.durationSec * PROMPTS.tts.speakingRateWordsPerSec);
  if (env.MOCK_MODE || !env.GEMINI_API_KEY) {
    await mockDelay(1500);
    recordMockGemini("naskah video");
    const p = short(b.productName, 40);
    const vo =
      b.durationSec <= 5
        ? `${b.hook} ${p}, ${short(b.benefits, 40)}. Cek keranjang kuning sekarang!`
        : `${b.hook} Aku pakai ${p} tiap hari, ${short(b.benefits, 60)}. Cocok banget buat ${short(b.audience, 30)}. Klik keranjang kuning sekarang sebelum promonya habis!`;
    const words = sanitizeAdCopy(vo).split(/\s+/).slice(0, Math.max(maxWords, 10)).join(" ");
    return {
      hook_text: sanitizeAdCopy(b.hook),
      voiceover_script: words,
      scene_1_image_prompt: `Indonesian UGC creator holding ${p} close to camera, ${style.label} style`,
      video_motion_prompt: "Creator smiles and slowly raises the product toward the camera",
      caption: `${sanitizeAdCopy(b.hook)} ✨ ${p} — ${short(b.benefits, 80)}. Checkout di keranjang kuning ya!`,
      hashtags: [
        ({ racun_shopee: "#racunshopee", review_jujur: "#reviewjujur", problem_solution: "#solusipraktis" } as Record<string, string>)[b.style] ?? "#racunshopee",
        "#tiktokshop",
        "#umkmindonesia", `#${p.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20) || "produklokal"}`],
    };
  }
  const vars = {
    ...b,
    styleLabel: style.label,
    bannedWords: PROMPTS.bannedWords.join(", "),
    durationSec: b.durationSec,
    maxWords,
  };
  const out = (await callGemini(render(PROMPTS.videoScript.system, vars), render(PROMPTS.videoScript.user, vars), "naskah video")) as VideoScript;
  return { ...out, voiceover_script: sanitizeAdCopy(out.voiceover_script ?? ""), hashtags: out.hashtags ?? [] };
}
