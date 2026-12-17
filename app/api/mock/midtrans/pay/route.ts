import { z } from "zod";
import { eq } from "drizzle-orm";
import { apiError, json } from "@/lib/http";
import { env } from "@/lib/env";
import { getDb, schema } from "@/lib/db";
import { buildMockNotification } from "@/lib/midtrans";

const Body = z.object({ orderId: z.string(), status: z.enum(["settlement", "expire"]).optional() });

/**
 * MOCK_MODE only — "Simulasi Bayar QRIS". Sends a correctly signed notification to our own
 * webhook over HTTP, so the real signature check + settlement path is exercised end to end.
 */
export async function POST(req: Request) {
  if (!env.MOCK_MODE) return apiError(404, "not_found", "Not found");
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return apiError(400, "invalid_input", "orderId wajib.");
  const trx = getDb().select().from(schema.transactions).where(eq(schema.transactions.orderId, parsed.data.orderId)).get();
  if (!trx) return apiError(404, "not_found", "Transaksi tidak ditemukan.");

  const notification = buildMockNotification(trx.orderId, trx.netAmount, parsed.data.status ?? "settlement");
  const origin = new URL(req.url).origin;
  const res = await fetch(`${origin}/api/webhooks/midtrans`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(notification),
  });
  return json({ ok: res.ok, webhookStatus: res.status, webhook: await res.json().catch(() => null) });
}
