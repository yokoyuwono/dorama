import { Icon } from "@/components/ui/Icon";
import { FIRST_ORDER } from "@/lib/pricing";
import { formatRupiah } from "@/lib/format";

const STEPS = [
  {
    icon: "add_photo_alternate",
    title: "Upload 1 foto produk",
    body: "Isi nama, keunggulan & target pembeli.",
  },
  {
    icon: "auto_awesome",
    title: "Cek preview gratis",
    body: "5 hook TikTok + foto AI influencer, tanpa login.",
  },
  {
    icon: "movie",
    title: "Bayar QRIS & render",
    body: `Video pertama cuma ${formatRupiah(FIRST_ORDER.priceIdr)}, lengkap suara, subtitle & musik.`,
  },
];

export function HowItWorks() {
  return (
    <section id="cara-kerja" className="scroll-mt-20 bg-light-surface-card border-y border-light-outline">
      <div className="max-w-[1200px] mx-auto px-gutter-md sm:px-gutter-xl py-section flex flex-col gap-gutter-lg">
        <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface text-center">Cara Kerja</h2>
        <ol className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
          {STEPS.map((s, i) => (
            <li key={s.title} className="bg-light-surface border border-light-outline rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <span className="w-10 h-10 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center">
                  <Icon name={s.icon} className="text-title-lg" />
                </span>
                <span className="font-headline text-headline-md text-light-outline-strong tabular-nums">0{i + 1}</span>
              </div>
              <h3 className="font-headline text-title-md text-light-on-surface">{s.title}</h3>
              <p className="font-body text-body-md text-light-muted text-pretty">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
