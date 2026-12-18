import { apiError, json } from "@/lib/http";
import { requireAdmin } from "@/lib/admin/guard";
import { sendAlert } from "@/lib/providers";

/** POST /api/admin/providers/test-alert → sends a test message to ALERT_WEBHOOK_URL. */
export async function POST() {
  const auth = await requireAdmin();
  if ("denied" in auth) return auth.denied;
  const r = await sendAlert("✅ Tes notifikasi KilatAds: peringatan saldo API akan dikirim ke sini.");
  if (!r.sent) return apiError(400, "alert_failed", `Notifikasi gagal dikirim: ${r.reason}.`);
  return json({ ok: true });
}
