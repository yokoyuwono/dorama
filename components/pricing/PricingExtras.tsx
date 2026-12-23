import { Icon } from "@/components/ui/Icon";
import { FIRST_ORDER, PRICING, type Action } from "@/lib/pricing";
import { formatRupiah } from "@/lib/format";

const ACTIONS = Object.entries(PRICING.actions).map(([code, a]) => ({ code, ...a }) as Action & { hooks?: number });

function quality(a: Action & { hooks?: number }) {
  if (a.code === "free_preview") return `${a.hooks ?? 5} hook + 1 foto ber-watermark`;
  return [a.resolution, a.durationSec ? `${a.durationSec} detik` : "9:16"].filter(Boolean).join(" • ");
}

/** "Berapa kredit per iklan?" table, promo/referral note and FAQ — all numbers from config/pricing.json. */
export function PricingExtras() {
  const promo = PRICING.promo.discountPct;
  const faqs = [
    {
      q: "Apakah kredit eceran bisa hangus?",
      a: `Tidak. Kredit eceran aktif selamanya. Kredit langganan di-reset tiap ${PRICING.subscription.periodDays} hari, sisanya tidak terbawa.`,
    },
    {
      q: "Bagaimana kalau render video gagal?",
      a: "Sistem mencoba ulang 1x. Kalau tetap gagal, kredit kembali otomatis ke saldo.",
    },
    {
      q: "Bayarnya pakai apa?",
      a: "QRIS dari e-wallet (GoPay, OVO, DANA, ShopeePay) atau m-banking apa pun. Kredit masuk otomatis setelah bayar.",
    },
    {
      q: "Harus daftar akun dulu?",
      a: "Tidak. Cukup isi WhatsApp atau email saat checkout, akun dibuat otomatis.",
    },
    {
      q: `Apa bedanya Video Hemat dan Video Pro?`,
      a: "Hemat 768p, cocok untuk tes banyak varian. Pro 1080p dengan gerakan kamera sinematik untuk iklan utama.",
    },
    {
      q: "Bisa coba dulu sebelum bayar?",
      a: `Bisa, preview gratis ${PRICING.freePreview.maxPerWindow}x per ${PRICING.freePreview.windowHours} jam. Order pertama: ${FIRST_ORDER.description} cuma ${formatRupiah(FIRST_ORDER.priceIdr)}.`,
    },
    {
      q: "Boleh dipakai untuk iklan berbayar?",
      a: "Boleh. Video MP4 9:16 bebas dipakai untuk iklan komersial.",
    },
  ];

  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pb-section flex flex-col gap-gutter-xl">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-7 flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md text-light-on-surface">Berapa kredit per iklan?</h2>
          <div className="overflow-x-auto rounded-lg border border-light-outline">
            <table className="w-full text-left">
              <thead className="bg-light-surface-card border-b border-light-outline">
                <tr className="font-label text-label-md text-light-muted">
                  <th scope="col" className="px-gutter-md py-3 font-medium">Hasil</th>
                  <th scope="col" className="px-gutter-md py-3 font-medium">Kualitas</th>
                  <th scope="col" className="px-gutter-md py-3 font-medium text-right">Kredit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline">
                {ACTIONS.map((a) => (
                  <tr key={a.code} className="font-body text-body-md text-light-on-surface">
                    <th scope="row" className="px-gutter-md py-3 font-label text-label-lg">
                      <span className="inline-flex items-center gap-gutter-xs">
                        <Icon name={a.code === "free_preview" ? "auto_awesome" : a.jobType === "image_pack" ? "image" : "movie"} className="text-body-lg text-light-muted" />
                        {a.label}
                      </span>
                    </th>
                    <td className="px-gutter-md py-3 text-light-muted">{quality(a)}</td>
                    <td className="px-gutter-md py-3 text-right tabular-nums">
                      {a.credits === 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-lime-soft text-light-on-primary-container font-label text-label-sm">Gratis</span>
                      ) : (
                        <span className="font-headline text-title-md">{a.credits}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="lg:col-span-5 rounded-lg bg-lime-soft border border-lime-hover/40 p-gutter-lg flex items-start gap-gutter-sm lg:mt-12">
          <Icon name="sell" className="text-title-lg text-light-on-primary-container shrink-0" />
          <p className="font-body text-body-md text-light-on-primary-container text-pretty">
            Punya kode promo atau link referral? <b className="font-label">Diskon {promo}%</b> untuk paket eceran.
          </p>
        </aside>
      </div>

      <div className="flex flex-col gap-gutter-md">
        <h2 className="font-headline text-headline-md text-light-on-surface">Pertanyaan yang sering ditanya</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
          {faqs.map((f) => (
            <details key={f.q} className="group rounded-md border border-light-outline bg-light-surface open:bg-light-surface-card px-gutter-md py-3">
              <summary className="flex items-center justify-between gap-gutter-sm cursor-pointer list-none font-label text-label-lg text-light-on-surface [&::-webkit-details-marker]:hidden">
                {f.q}
                <Icon name="expand_more" className="text-title-lg text-light-muted transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-gutter-sm font-body text-body-md text-light-muted text-pretty">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
