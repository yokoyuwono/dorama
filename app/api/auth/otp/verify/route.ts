import { z } from "zod";
import { apiError, json, ipHash } from "@/lib/http";
import { parseContact } from "@/lib/contact";
import { verifyOtp } from "@/lib/auth/otp";
import { publicUser, setSessionCookie } from "@/lib/auth/session";
import { findOrCreateUserByContact } from "@/lib/users";

const Body = z.object({ contact: z.string(), code: z.string().regex(/^\d{4}$/), name: z.string().max(80).optional() });

/** POST { contact, code, name? } → verifies OTP, creates the user if new, sets the session cookie. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return apiError(400, "invalid_input", "Kode OTP harus 4 digit angka.");
  const contact = parseContact(parsed.data.contact);
  if (!contact) return apiError(400, "invalid_contact", "Kontak tidak valid.");

  const res = verifyOtp(contact.value, parsed.data.code);
  if (!res.ok) {
    const msg = {
      invalid: "Kode OTP salah. Periksa lagi ya.",
      expired: "Kode OTP sudah kedaluwarsa. Minta kode baru.",
      too_many_attempts: "Terlalu banyak percobaan. Minta kode baru.",
    }[res.reason];
    return apiError(400, `otp_${res.reason}`, msg);
  }

  const user = findOrCreateUserByContact(contact, ipHash(req));
  if (parsed.data.name && !user.name) {
    const { getDb, schema } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");
    getDb().update(schema.users).set({ name: parsed.data.name }).where(eq(schema.users.id, user.id)).run();
    user.name = parsed.data.name;
  }
  await setSessionCookie(user.id);
  return json({ ok: true, user: publicUser(user) });
}
