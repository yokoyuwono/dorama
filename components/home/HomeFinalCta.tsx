import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { FIRST_ORDER } from "@/lib/pricing";
import { formatRupiah } from "@/lib/format";

/** Closing call to action: back to the form; full price list lives on /pricing. */
export function HomeFinalCta() {
  return (
    <section className="max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl py-section">
      <div className="rounded-xl bg-light-secondary text-light-on-secondary px-gutter-lg py-gutter-xl flex flex-col items-center text-center gap-gutter-md">
        <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-balance">Coba Gratis Sekarang</h2>
        <p className="font-body text-body-lg text-light-surface-container text-balance">
          Preview gratis tanpa login. Video pertama cuma <b className="font-label text-light-primary">{formatRupiah(FIRST_ORDER.priceIdr)}</b>.
        </p>
        <ButtonLink href="#prompt-studio" size="lg" iconRight="arrow_upward">
          Mulai dari Foto Produkmu
        </ButtonLink>
        <Link href="/pricing" className="font-label text-label-md text-light-surface-container underline underline-offset-2 hover:text-light-on-secondary">
          Lihat semua paket
        </Link>
      </div>
    </section>
  );
}
