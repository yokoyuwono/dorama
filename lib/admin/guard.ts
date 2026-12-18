import "server-only";
import { apiError } from "@/lib/http";
import { getSessionUser } from "@/lib/auth/session";

/** For /api/admin/* routes: the signed-in admin, or an error response to return as is. */
export async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) return { denied: apiError(401, "unauthorized", "Silakan masuk sebagai admin.") } as const;
  if (user.role !== "admin") return { denied: apiError(403, "forbidden", "Halaman ini khusus admin.") } as const;
  return { admin: user } as const;
}

/** Page/limit from a query string: page ≥ 1, limit 1..100 (default 50). */
export function paging(params: URLSearchParams) {
  const page = Math.max(1, Number(params.get("page")) || 1);
  const limit = Math.min(100, Math.max(1, Number(params.get("limit")) || 50));
  return { page, limit, offset: (page - 1) * limit };
}
