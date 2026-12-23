import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { FIRST_ORDER } from "@/lib/pricing";
import type { Contact } from "@/lib/contact";

/**
 * Whether the "Video Pertama" offer is still open: the buyer (by account or by WhatsApp/email)
 * has never paid for anything, and the offer was never paid for with that contact.
 */
export function firstOrderEligible(who: { userId?: string | null; contact?: Contact | null }) {
  const db = getDb();
  const t = schema.transactions;
  const userIds = new Set<string>();
  if (who.userId) userIds.add(who.userId);
  if (who.contact) {
    const col = who.contact.kind === "email" ? schema.users.email : schema.users.whatsapp;
    const u = db.select({ id: schema.users.id }).from(schema.users).where(eq(col, who.contact.value)).get();
    if (u) userIds.add(u.id);
  }
  for (const id of userIds) {
    const paid = db.select({ id: t.id }).from(t).where(and(eq(t.userId, id), eq(t.status, "settlement"))).get();
    if (paid) return false;
  }
  if (who.contact) {
    const used = db
      .select({ id: t.id })
      .from(t)
      .where(and(eq(t.packageCode, FIRST_ORDER.code), eq(t.status, "settlement"), eq(t.contact, who.contact.value)))
      .get();
    if (used) return false;
  }
  return true;
}
