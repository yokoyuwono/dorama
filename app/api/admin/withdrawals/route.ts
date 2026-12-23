import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { apiError, json } from "@/lib/http";
import { getSessionUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { markWithdrawalPaid } from "@/lib/affiliate";

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) return apiError(401, "unauthorized", "Silakan masuk sebagai admin.");
  if (user.role !== "admin") return apiError(403, "forbidden", "Halaman ini khusus admin.");
  return null;
}

/** GET /api/admin/withdrawals → recent affiliate withdrawal requests (Friday payout queue). */
export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  const rows = getDb()
    .select({
      id: schema.withdrawals.id,
      amount: schema.withdrawals.amount,
      method: schema.withdrawals.method,
      account: schema.withdrawals.account,
      accountName: schema.withdrawals.accountName,
      status: schema.withdrawals.status,
      createdAt: schema.withdrawals.createdAt,
      paidAt: schema.withdrawals.paidAt,
      code: schema.affiliates.code,
    })
    .from(schema.withdrawals)
    .innerJoin(schema.affiliates, eq(schema.affiliates.id, schema.withdrawals.affiliateId))
    .orderBy(desc(schema.withdrawals.createdAt))
    .limit(50)
    .all();
  return json({ withdrawals: rows });
}

const Body = z.object({ id: z.string() });

/** POST /api/admin/withdrawals { id } → mark a requested withdrawal as paid (commissions → paid). */
export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return apiError(400, "invalid_input", "id wajib.");
  const w = markWithdrawalPaid(parsed.data.id);
  if (!w) return apiError(409, "not_requested", "Pengajuan tidak ditemukan atau sudah diproses.");
  return json({ ok: true, withdrawal: w });
}
