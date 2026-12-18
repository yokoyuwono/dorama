"use client";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/Icon";
import { PROMPTS } from "@/lib/prompts";
import { DEMOS, type Demo } from "@/components/demo/data";

const styleLabel = (code: string) => PROMPTS.styles.find((s) => s.code === code)?.label ?? code;

/** "Contoh Hasil": pre-rendered demo videos; picking one fills the form with that example. */
export function DemoGallery({ onPick }: { onPick: (d: Demo) => void }) {
  return (
    <section id="contoh-hasil" className="scroll-mt-20 max-w-[1200px] w-full mx-auto px-gutter-md sm:px-gutter-xl pt-gutter-md pb-section flex flex-col gap-gutter-md">
      <div className="flex flex-col gap-gutter-xs sm:items-center sm:text-center">
        <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">Contoh Hasil</h2>
        <p className="font-body text-body-md text-light-muted">Dari 1 foto produk jadi video siap posting.</p>
      </div>
      <div className="-mx-gutter-md px-gutter-md sm:mx-0 sm:px-0 flex sm:grid sm:grid-cols-3 lg:max-w-[880px] lg:w-full lg:mx-auto gap-gutter-md overflow-x-auto snap-x snap-mandatory scroll-px-gutter-md sm:scroll-px-0 pb-2 sm:pb-0">
        {DEMOS.map((d) => (
          <DemoCard key={d.slug} demo={d} onPick={() => onPick(d)} />
        ))}
      </div>
    </section>
  );
}

function DemoCard({ demo, onPick }: { demo: Demo; onPick: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);

  // Play only while on screen (saves data on mobile); respect reduced motion.
  useEffect(() => {
    const v = ref.current;
    if (!v || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => null) : v.pause()), { threshold: 0.4 });
    io.observe(v);
    return () => io.disconnect();
  }, []);

  return (
    <article className="snap-start shrink-0 w-[72%] sm:w-auto flex flex-col gap-gutter-sm">
      <div className="relative aspect-[9/16] rounded-lg overflow-hidden border border-light-outline bg-light-surface-container">
        <video
          ref={ref}
          src={demo.videoUrl}
          poster={demo.posterUrl}
          muted
          loop
          playsInline
          preload="none"
          aria-label={`Contoh video iklan ${demo.brief.productName}`}
          className="w-full h-full object-cover"
        />
        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-light-surface/95 border border-light-outline text-light-on-surface font-label text-label-sm shadow-sm">
          {styleLabel(demo.brief.style)}
        </span>
        <figure className="absolute bottom-3 right-3 w-[30%] rounded-md overflow-hidden border-2 border-light-surface shadow-md bg-light-surface">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={demo.photo.url} alt={`Foto asli ${demo.brief.productName}`} className="w-full aspect-square object-cover" />
          <figcaption className="px-1 py-0.5 text-center font-label text-[10px] leading-3 text-light-on-surface">Foto asli</figcaption>
        </figure>
      </div>
      <div className="flex items-start justify-between gap-gutter-sm">
        <div className="flex flex-col min-w-0">
          <span className="font-label text-label-sm text-light-muted">{demo.category}</span>
          <span className="font-headline text-title-md text-light-on-surface truncate">{demo.brief.productName}</span>
        </div>
      </div>
      <button
        type="button"
        onClick={onPick}
        className="self-start inline-flex items-center gap-1 font-label text-label-md text-light-on-surface hover:gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary rounded"
      >
        Coba contoh ini <Icon name="arrow_forward" className="text-body-lg" />
      </button>
    </article>
  );
}
