import { json } from "@/lib/http";
import { clearSessionCookie } from "@/lib/auth/session";

export async function POST() {
  await clearSessionCookie();
  return json({ ok: true });
}
