/** Shared formatting helpers — safe to import from client and server. */
export function formatRupiah(n: number, opts: { compact?: boolean } = {}) {
  if (opts.compact) {
    if (n >= 1_000_000) return `Rp ${(n / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 3 })}jt`;
    if (n >= 1_000) return `Rp ${(n / 1_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })}rb`;
  }
  return "Rp " + Math.round(n).toLocaleString("id-ID");
}

export function formatDate(d: Date | number | string, withTime = false) {
  const date = new Date(d);
  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export function timeAgo(d: Date | number | string) {
  const diff = Date.now() - new Date(d).getTime();
  const m = Math.round(diff / 60000);
  if (m < 1) return "baru saja";
  if (m < 60) return `${m} menit lalu`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const days = Math.round(h / 24);
  return `${days} hari lalu`;
}

/** Mask an email / WhatsApp number for display: bu***@gmail.com, 0812****7890 */
export function maskContact(c: string) {
  if (c.includes("@")) {
    const [u, d] = c.split("@");
    return `${u.slice(0, 2)}***@${d}`;
  }
  return c.length > 8 ? `${c.slice(0, 4)}****${c.slice(-4)}` : c;
}

export function cn(...cls: Array<string | false | null | undefined>) {
  return cls.filter(Boolean).join(" ");
}
