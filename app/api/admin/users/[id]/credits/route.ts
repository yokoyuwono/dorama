import { z } from "zod";
import { eq } from "drizzle-orm";
import { apiError, json } from "@/lib/http";
import { requireAdmin } from "@/lib/admin/guard";
import { getDb, schema } from "@/lib/db";
import { deductCredits, grantCredits } from "@/lib/credits";

const Body = z.object({
  amount: z.number().int().min(-10000).max(10000).refine((n) => n !== 0, "Jumlah tidak boleh 0."),
  note: z.string().trim().min(3).max(120),
});

/**
 * POST /api/admin/users/:id/credits { amount, note } → { credits }
 * Positive: admin_grant (compensation, bonus). Negative: admin_deduct, never below 0.
 * The note and the admin are kept in the ledger's reference_id.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ("denied" in auth) return auth.denied;
  const { id } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return apiError(400, "invalid_input", "Isi jumlah kredit (bukan 0, maks 10.000) dan catatan minimal 3 huruf.");
  const user = getDb().select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, id)).get();
  if (!user) return apiError(404, "not_found", "Pengguna tidak ditemukan.");
  const { amount, note } = parsed.data;
  const ref = `admin:${auth.admin.email ?? auth.admin.id} · ${note}`.slice(0, 160);
  if (amount > 0) return json({ credits: grantCredits(id, amount, "admin_grant", ref) });
  const left = deductCredits(id, -amount, "admin_deduct", ref);
  if (left === null) return apiError(409, "insufficient_credits", "Saldo pengguna lebih kecil dari jumlah yang dikurangi.");
  return json({ credits: left });
}
