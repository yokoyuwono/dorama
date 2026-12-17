import { z } from "zod";
import { apiError, json, ipHash } from "@/lib/http";
import { parseContact } from "@/lib/contact";
import { issueOtp } from "@/lib/auth/otp";
import { rateLimit } from "@/lib/ratelimit";
import { env } from "@/lib/env";

const Body = z.object({ contact: z.string().min(3) });

/** POST { contact } → sends a 4-digit OTP. Mock mode returns it as devCode. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  const contact = parsed.success ? parseContact(parsed.data.contact) : null;
  if (!contact) return apiError(400, "invalid_contact", "Masukkan email atau nomor WhatsApp yang valid (contoh: 0812xxxxxxx).");

  const rl = await rateLimit(`otp:${ipHash(req)}`, 10, 10 * 60_000);
  if (!rl.allowed) return apiError(429, "rate_limited", "Terlalu banyak permintaan kode. Coba lagi beberapa menit lagi.");

  const { code, expiresInSec } = issueOtp(contact.value);
  return json({
    ok: true,
    contact: contact.value,
    channel: contact.kind,
    expiresInSec,
    ...(env.MOCK_MODE ? { devCode: code } : {}),
  });
}
