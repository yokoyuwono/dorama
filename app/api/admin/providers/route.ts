import { z } from "zod";
import { apiError, json } from "@/lib/http";
import { requireAdmin } from "@/lib/admin/guard";
import { env } from "@/lib/env";
import { checkAlert, getAllProviderStatus, PROVIDER_IDS, setProviderBalance } from "@/lib/providers";

/** GET /api/admin/providers[?refresh=1] → remaining balance per AI provider + alert settings. */
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ("denied" in auth) return auth.denied;
  const refresh = new URL(req.url).searchParams.get("refresh") === "1";
  const providers = await getAllProviderStatus({ refreshLive: refresh });
  return json({ providers, mock: env.MOCK_MODE, webhook: Boolean(env.ALERT_WEBHOOK_URL) });
}

const Body = z.object({
  provider: z.enum(PROVIDER_IDS as [string, ...string[]]),
  balance: z.number().min(0).max(1_000_000_000),
  lowThreshold: z.number().min(0).max(1_000_000_000).nullable().optional(),
});

/** POST /api/admin/providers { provider, balance, lowThreshold? } → records a top-up (balance now on the provider's billing page). */
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ("denied" in auth) return auth.denied;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "invalid_body", "Isi saldo dengan angka yang valid.");
  const { provider, balance, lowThreshold } = parsed.data;
  const p = provider as (typeof PROVIDER_IDS)[number];
  setProviderBalance(p, balance, lowThreshold ?? null, auth.admin.email ?? auth.admin.id);
  await checkAlert(p);
  return json({ ok: true });
}
