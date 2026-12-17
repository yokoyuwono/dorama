import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { Contact } from "@/lib/contact";
import { env } from "@/lib/env";

/** Find a user by email/WhatsApp or create one. Admin role comes from ADMIN_EMAILS. */
export function findOrCreateUserByContact(contact: Contact, ipHash?: string) {
  const db = getDb();
  const col = contact.kind === "email" ? schema.users.email : schema.users.whatsapp;
  const found = db.select().from(schema.users).where(eq(col, contact.value)).get();
  if (found) return found;
  const isAdmin = contact.kind === "email" && env.ADMIN_EMAILS.includes(contact.value);
  return db
    .insert(schema.users)
    .values({
      email: contact.kind === "email" ? contact.value : null,
      whatsapp: contact.kind === "whatsapp" ? contact.value : null,
      role: isAdmin ? "admin" : "user",
      signupIpHash: ipHash ?? null,
    })
    .returning()
    .get();
}

export function getUserById(id: string) {
  return getDb().select().from(schema.users).where(eq(schema.users.id, id)).get() ?? null;
}
