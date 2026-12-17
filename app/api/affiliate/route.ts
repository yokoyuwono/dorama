import { apiError, json } from "@/lib/http";
import { getSessionUser } from "@/lib/auth/session";
import { getAffiliateForUser } from "@/lib/affiliate";
import { buildDashboard } from "./_shared";

/** GET /api/affiliate → dashboard data for the signed-in user (affiliate: null when not joined yet). */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return apiError(401, "unauthorized", "Silakan masuk dulu untuk membuka dashboard affiliate.");
  return json(buildDashboard(user, getAffiliateForUser(user.id)));
}
