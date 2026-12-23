import { apiError, json } from "@/lib/http";
import { verifySignature, type MidtransNotification } from "@/lib/midtrans";
import { handleMidtransNotification } from "@/lib/payments";

/**
 * POST /api/webhooks/midtrans — Midtrans HTTP notification.
 * 403 when SHA512(order_id + status_code + gross_amount + SERVER_KEY) does not match.
 * Idempotent: re-delivered notifications return 200 without granting credits twice.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as MidtransNotification | null;
  if (!body?.order_id) return apiError(400, "invalid_payload", "Payload tidak valid.");
  if (!verifySignature(body)) return apiError(403, "invalid_signature", "Signature tidak valid.");

  const result = handleMidtransNotification(body);
  if (!result.ok) {
    // 404/400 make Midtrans retry; amount mismatch is suspicious → reject.
    return apiError(result.reason === "not_found" ? 404 : 400, result.reason, "Notifikasi ditolak.");
  }
  return json({ ok: true, outcome: result.outcome });
}
