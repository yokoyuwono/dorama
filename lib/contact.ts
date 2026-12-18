/** Normalize & validate a buyer contact: email or Indonesian WhatsApp number. */
export type Contact = { kind: "email" | "whatsapp"; value: string };

export function parseContact(raw: string): Contact | null {
  const v = (raw || "").trim();
  if (!v) return null;
  if (v.includes("@")) {
    const email = v.toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? { kind: "email", value: email } : null;
  }
  let digits = v.replace(/[^\d+]/g, "");
  if (digits.startsWith("+62")) digits = "0" + digits.slice(3);
  else if (digits.startsWith("62")) digits = "0" + digits.slice(2);
  if (!/^08\d{8,12}$/.test(digits)) return null;
  return { kind: "whatsapp", value: digits };
}
