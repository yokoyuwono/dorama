/**
 * Demo walkthroughs ("Contoh Hasil"): a filled-in brief plus pre-rendered files in /public/contoh/<slug>/.
 * Nothing here is processed — the home form, the preview and the render screens just load these files.
 * Regenerate the files with the real pipeline once the AI APIs are live (same names, same folders).
 */
import type { StyleCode } from "@/lib/prompts";

export type Brief = { productName: string; benefits: string; audience: string; style: StyleCode };

export type Demo = {
  slug: string;
  /** product category shown on the gallery card */
  category: string;
  brief: Brief;
  photo: { url: string; fileName: string };
  conceptUrl: string;
  videoUrl: string;
  posterUrl: string;
  srtUrl: string;
  durationSec: number;
  /** hooks[0] is the one spoken in the video */
  hooks: string[];
  caption: string;
  hashtags: string[];
};

const files = (slug: string) => ({
  conceptUrl: `/contoh/${slug}/concept.jpg`,
  videoUrl: `/contoh/${slug}/video.mp4`,
  posterUrl: `/contoh/${slug}/poster.jpg`,
  srtUrl: `/contoh/${slug}/subtitle.srt`,
});

export const DEMOS: Demo[] = [
  {
    slug: "serum",
    category: "Skincare",
    brief: {
      productName: "Serum Wajah Glowing 30ml",
      benefits: "Mencerahkan kulit kusam dalam 7 hari, tekstur ringan tidak lengket, sudah BPOM",
      audience: "Wanita 18–30 tahun, kulit kusam & berminyak",
      style: "racun_shopee",
    },
    photo: { url: "/demo/serum-glow.png", fileName: "serum-glow-30ml.png" },
    ...files("serum"),
    durationSec: 8.6,
    hooks: [
      "Stop scroll! Serum Wajah Glowing 30ml ini lagi viral dan aku ngerti kenapa…",
      "Keranjang kuning paling worth it bulan ini: Serum Wajah Glowing 30ml!",
      "Kulit kusam? Ini racun yang beneran kepake tiap pagi.",
      "Cerah dalam 7 hari, tekstur ringan, sudah BPOM. Checkout sebelum habis!",
      "3 alasan Serum Wajah Glowing 30ml wajib masuk keranjangmu hari ini 👇",
    ],
    caption:
      "Stop scroll! Serum Wajah Glowing 30ml ini lagi viral dan aku ngerti kenapa… ✨ Mencerahkan kulit kusam dalam 7 hari, tekstur ringan tidak lengket, sudah BPOM. Checkout di keranjang kuning ya!",
    hashtags: ["#racunshopee", "#tiktokshop", "#skincareviral", "#umkmindonesia"],
  },
  {
    slug: "kopi",
    category: "F&B",
    brief: {
      productName: "Kopi Susu Gula Aren Pouch 500ml",
      benefits: "Rasa creamy ala kafe, gula aren asli, tahan 5 hari di kulkas",
      audience: "Pekerja kantoran & mahasiswa pencinta kopi",
      style: "review_jujur",
    },
    photo: { url: "/demo/kopi-susu.png", fileName: "kopi-susu-gula-aren.png" },
    ...files("kopi"),
    durationSec: 8.9,
    hooks: [
      "Jujur, awalnya aku skeptis sama Kopi Susu Gula Aren Pouch 500ml. Ternyata…",
      "Udah 2 minggu minum kopi susu ini, review tanpa endorse.",
      "Yang aku suka: creamy ala kafe, gula aren asli, tahan 5 hari di kulkas.",
      "Buat yang ngopi tiap pagi tapi masih ragu, tonton sampai habis.",
      "Plus minus Kopi Susu Gula Aren setelah aku coba sendiri, no filter.",
    ],
    caption:
      "Jujur, awalnya aku skeptis sama Kopi Susu Gula Aren Pouch 500ml. Ternyata… ✨ Rasa creamy ala kafe, gula aren asli, tahan 5 hari di kulkas. Checkout di keranjang kuning ya!",
    hashtags: ["#reviewjujur", "#tiktokshop", "#kopisusu", "#umkmindonesia"],
  },
  {
    slug: "keripik",
    category: "Camilan",
    brief: {
      productName: "Keripik Kaca Pedas Daun Jeruk 250gr",
      benefits: "Renyah tahan lama, pedasnya nampol pakai cabai asli, wangi daun jeruk, tanpa pengawet",
      audience: "Anak kos & pecinta camilan pedas",
      style: "racun_shopee",
    },
    photo: { url: "/demo/keripik-pedas.png", fileName: "keripik-kaca-pedas.png" },
    ...files("keripik"),
    durationSec: 7.2,
    hooks: [
      "Keranjang kuning paling worth it bulan ini: Keripik Kaca Pedas Daun Jeruk 250gr!",
      "Stop scroll! Keripik pedas ini lagi viral dan aku ngerti kenapa…",
      "Anak kos wajib punya: pedasnya nampol, wangi daun jeruk.",
      "Renyah tahan lama, tanpa pengawet. Checkout sebelum kehabisan!",
      "3 alasan keripik ini selalu habis duluan di kosan 👇",
    ],
    caption:
      "Keranjang kuning paling worth it bulan ini: Keripik Kaca Pedas Daun Jeruk 250gr! ✨ Renyah tahan lama, pedasnya nampol pakai cabai asli, wangi daun jeruk, tanpa pengawet. Checkout di keranjang kuning ya!",
    hashtags: ["#racunshopee", "#tiktokshop", "#camilanpedas", "#umkmindonesia"],
  },
];

export function getDemo(slug: string) {
  return DEMOS.find((d) => d.slug === slug) ?? null;
}

export function sameBrief(a: Brief, b: Brief) {
  return a.productName === b.productName && a.benefits === b.benefits && a.audience === b.audience && a.style === b.style;
}
