import { apiError, ipHash, json } from "@/lib/http";
import { env } from "@/lib/env";
import { resetRateLimit } from "@/lib/ratelimit";
import { PREVIEW_RATE_KEY } from "../shared";

/** DELETE /api/preview/limit — MOCK_MODE only: reset this visitor's Free Preview quota (demo helper). */
export async function DELETE(req: Request) {
  if (!env.MOCK_MODE) return apiError(404, "not_found", "Not found");
  resetRateLimit(PREVIEW_RATE_KEY(ipHash(req)));
  return json({ ok: true });
}
