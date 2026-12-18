/** Typed accessors over config/prompts.json + tiny {{var}} templating. */
import prompts from "@/config/prompts.json";

export const PROMPTS = prompts;
export type StyleCode = "racun_shopee" | "review_jujur" | "problem_solution";

export function getStyle(code: string) {
  return prompts.styles.find((s) => s.code === code) ?? prompts.styles[0];
}

export function render(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k] ?? ""));
}

/** Remove/soften banned ad words (case-insensitive). */
export function sanitizeAdCopy(text: string) {
  let out = text;
  for (const w of prompts.bannedWords) {
    out = out.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "");
  }
  return out.replace(/\s{2,}/g, " ").trim();
}
