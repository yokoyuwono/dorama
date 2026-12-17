/**
 * fal.ai queue API helper (submit → poll → result). Used by image/video services when
 * MOCK_MODE=false. Network errors / 5xx are raised as RetryableError (1x auto-retry).
 */
import "server-only";
import { env } from "@/lib/env";
import { RetryableError } from "@/lib/queue/errors";

export const FAL_MODELS = {
  image: process.env.FAL_IMAGE_MODEL || "fal-ai/nano-banana-2/edit",
  videoHemat: process.env.FAL_VIDEO_HEMAT_MODEL || "fal-ai/minimax/hailuo-03/standard/image-to-video",
  videoPro: process.env.FAL_VIDEO_PRO_MODEL || "fal-ai/kling-video/v3/turbo/pro/image-to-video",
};

export async function falRun<T>(model: string, input: Record<string, unknown>, opts: { timeoutMs?: number } = {}): Promise<T> {
  if (!env.FAL_KEY) throw new Error("FAL_KEY is empty. Set MOCK_MODE=true or provide FAL_KEY.");
  const headers = { Authorization: `Key ${env.FAL_KEY}`, "Content-Type": "application/json" };
  let submit: Response;
  try {
    submit = await fetch(`https://queue.fal.run/${model}`, { method: "POST", headers, body: JSON.stringify(input) });
  } catch (e) {
    throw new RetryableError(`fal.ai submit network error`, e);
  }
  if (submit.status >= 500) throw new RetryableError(`fal.ai submit ${submit.status}`);
  if (!submit.ok) throw new Error(`fal.ai submit ${submit.status}: ${await submit.text()}`);
  const { status_url, response_url } = (await submit.json()) as { status_url: string; response_url: string };

  const deadline = Date.now() + (opts.timeoutMs ?? 6 * 60_000);
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 2500));
    let s: Response;
    try {
      s = await fetch(status_url, { headers });
    } catch (e) {
      throw new RetryableError("fal.ai status network error", e);
    }
    const st = (await s.json()) as { status: string };
    if (st.status === "COMPLETED") {
      const r = await fetch(response_url, { headers });
      if (!r.ok) throw new RetryableError(`fal.ai result ${r.status}`);
      return (await r.json()) as T;
    }
    if (st.status === "FAILED" || st.status === "ERROR") throw new Error(`fal.ai job failed (${model})`);
  }
  throw new RetryableError(`fal.ai timeout (${model})`);
}
