import { json } from "@/lib/http";
import { requireAdmin } from "@/lib/admin/guard";
import { getOverview } from "@/lib/admin/stats";

const PERIODS = [1, 7, 30, 90];

/** GET /api/admin/overview?days=7|30|90 → owner dashboard numbers (see lib/admin/stats.ts). */
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ("denied" in auth) return auth.denied;
  const d = Number(new URL(req.url).searchParams.get("days"));
  return json(getOverview(PERIODS.includes(d) ? d : 7));
}
