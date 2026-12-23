import { and, desc, eq, ne } from "drizzle-orm";
import { apiError, json } from "@/lib/http";
import { getDb, schema } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { serializeListItem } from "./serialize";

/** GET /api/jobs — current user's render jobs (Proyek Saya), newest first. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return apiError(401, "unauthorized", "Masuk dulu untuk melihat proyekmu.");
  const rows = getDb()
    .select()
    .from(schema.renderJobs)
    .where(and(eq(schema.renderJobs.userId, user.id), ne(schema.renderJobs.jobType, "free_preview")))
    .orderBy(desc(schema.renderJobs.createdAt))
    .limit(100)
    .all();
  return json({ jobs: rows.map(serializeListItem) }, { headers: { "Cache-Control": "no-store" } });
}
