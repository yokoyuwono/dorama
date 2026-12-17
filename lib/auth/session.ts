/**
 * Minimal signed-cookie session (HMAC-SHA256). In production this is replaced by
 * Supabase Auth (Magic Link / WhatsApp OTP); the helpers below keep the same API.
 */
import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { env } from "@/lib/env";
import { getDb, schema } from "@/lib/db";
import type { User } from "@/lib/db/schema";

export const SESSION_COOKIE = "ka_session";
const MAX_AGE_SEC = 60 * 60 * 24 * 30;

function sign(payload: string) {
  return crypto.createHmac("sha256", env.SESSION_SECRET).update(payload).digest("base64url");
}

export function encodeSession(userId: string) {
  const exp = Date.now() + MAX_AGE_SEC * 1000;
  const payload = `${userId}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

export function decodeSession(token: string | undefined | null): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  const expected = sign(`${userId}.${exp}`);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (Number(exp) < Date.now()) return null;
  return userId;
}

export async function setSessionCookie(userId: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, encodeSession(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: env.APP_URL.startsWith("https://"),
    path: "/",
    maxAge: MAX_AGE_SEC,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

/** Current user from the session cookie, or null. Works in route handlers & server components. */
export async function getSessionUser(): Promise<User | null> {
  const jar = await cookies();
  const userId = decodeSession(jar.get(SESSION_COOKIE)?.value);
  if (!userId) return null;
  const db = getDb();
  return db.select().from(schema.users).where(eq(schema.users.id, userId)).get() ?? null;
}

/** Public, serializable view of a user for API responses. */
export function publicUser(u: User) {
  return {
    id: u.id,
    email: u.email,
    whatsapp: u.whatsapp,
    name: u.name,
    role: u.role,
    credits: u.credits,
  };
}
export type PublicUser = ReturnType<typeof publicUser>;
