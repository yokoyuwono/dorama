/** Static content for the home page (presets, style cards, sample photos). Prices never live here. */
import type { StyleCode } from "@/lib/prompts";

export type Brief = { productName: string; benefits: string; audience: string; style: StyleCode };

export type SamplePhoto = { url: string; fileName: string; label: string };

export const SAMPLE_PHOTOS: Record<"serum" | "kopi", SamplePhoto> = {
  serum: { url: "/demo/serum-glow.png", fileName: "serum-glow-30ml.png", label: "Serum Glow 30ml" },
  kopi: { url: "/demo/kopi-susu.png", fileName: "kopi-susu-gula-aren.png", label: "Kopi Susu Gula Aren" },
};

export type Preset = { id: string; /** shown as a quick-fill chip when set */ chip?: string; brief: Brief; sample?: keyof typeof SAMPLE_PHOTOS };

export const PRESETS: Preset[] = [
  {
    id: "skincare",
    chip: "Racun Shopee Skincare",
    sample: "serum",
    brief: {
      productName: "Serum Wajah Glowing 30ml",
      benefits: "Mencerahkan kulit kusam dalam 7 hari, tekstur ringan tidak lengket, sudah BPOM",
      audience: "Wanita 18–30 tahun, kulit kusam & berminyak",
      style: "racun_shopee",
    },
  },
  {
    id: "kopi",
    chip: "Review Jujur Kopi",
    sample: "kopi",
    brief: {
      productName: "Kopi Susu Gula Aren Pouch 500ml",
      benefits: "Rasa creamy ala kafe, gula aren asli, tahan 5 hari di kulkas",
      audience: "Pekerja kantoran & mahasiswa pencinta kopi",
      style: "review_jujur",
    },
  },
  {
    id: "fashion",
    chip: "Promo Fashion",
    brief: {
      productName: "Outerwear Linen Oversize Premium",
      benefits: "Bahan linen adem dipakai seharian, potongan oversize, promo payday diskon 40%",
      audience: "Wanita 20–35 tahun yang aktif & suka OOTD",
      style: "problem_solution",
    },
  },
  {
    id: "gadget",
    brief: {
      productName: "TWS Earbuds Bass Boost",
      benefits: "Bass mantap, baterai tahan 30 jam, latency rendah untuk gaming, garansi resmi",
      audience: "Gamer & anak muda 17–28 tahun",
      style: "review_jujur",
    },
  },
];

export type StyleCard = { id: string; tag: string; title: string; subtitle: string; image: string; gradient: string; presetId: string; style: StyleCode };

/** "Gaya Iklan Populer" — images from the Stitch export (remote), gradient fallback when offline. */
export const STYLE_CARDS: StyleCard[] = [
  { id: "racun", tag: "Racun Shopee", title: "RACUN SHOPEE", subtitle: "Skincare & Beauty", image: "https://lh3.googleusercontent.com/aida/ALJJyrCINQ7IjkJfqFKiQnwb9ra-JzzDN_eHpQ0qqHXjSemLliUEBiv2UKW16J7QKietk7EPeldfP-l9U1x_R_BIkRcqPktccbH2p4J6bG7_AXW3MLNxzyq4r_gwHsMt5CMsOG1ZFo5qmuS7YzJZ_cT8XcqK641swqmTxuF47rvXXW4hpBZrJN9sLM-t4plNrGk3QYvyORXlkwaGcdoRvCg9mIBIr85r9E895bu2RfUU__c6ohEmUohSs3GqsQs", gradient: "from-lime-soft via-emerald-100 to-light-surface-container", presetId: "skincare", style: "racun_shopee" },
  { id: "review", tag: "Review Jujur", title: "REVIEW JUJUR", subtitle: "F&B & Kuliner", image: "https://lh3.googleusercontent.com/aida/ALJJyrBAVQXkNRxW5O60BuEMO42F_RcXCbeXBlXAUDDHH-4bAI6ZBkCLsfkcMwJBQzcoTOiXMnduIXbosI7z6SrMSpETo3oo3QzQI8EO2ACMMjM4FSj1-3jQT32eA8dG3kGtHc7BYrbiOue724_bQNe0Cj1dMm5z_xG-oG2wypD6EELYzS7cytt6OlYZO0NJNXw4IprL9kXgn8rusWgeYj-6gxWe3b78dld9bWwlciVwjBjceZaFurVB", gradient: "from-amber-100 via-orange-50 to-light-surface-container", presetId: "kopi", style: "review_jujur" },
  { id: "unboxing", tag: "Unboxing", title: "UNBOXING", subtitle: "Gadget & Aksesoris", image: "https://lh3.googleusercontent.com/aida/ALJJyrA6OPusBNNsO8mUoiaCM0Hk4gP4vwtOMEwhiMZHLUEJR_TLjz4bmbRGzInkod8ZBzJj70zDuNgYXNdIQkT-s9GF_NzO2uRdm6iNe1dpT2vUQ3PLaRtuCtOkhAqb0c85eLGpmvT5EG_Go2WDgNGUAaYkmdKrQmv3haMLO9yi5MVtTry2lSrBiB9rfY6MK_0dtcBR-zuarmBLG3AGDcSsAjVu_hkjcKlXZl6P71IlsCTjoPaHlYMG2Z2PVw", gradient: "from-sky-100 via-indigo-50 to-light-surface-container", presetId: "gadget", style: "review_jujur" },
  { id: "before-after", tag: "Before-After", title: "BEFORE-AFTER", subtitle: "Hasil 7 Hari", image: "https://lh3.googleusercontent.com/aida/ALJJyrD-tlCAY0W-HWuZXNC7dcE_BZWgXSBtxVwfE22Lc2OJQiN8TFJSwjZsveJdvNpf2we54cSZFKH-WECtLdJF9urVeMTmzJtOsRxXYBRV2ritI0-i_wyfDoN7hyTTzpnXdgkY2ZCoEF-fzE1Y9ZPBYSPSQF7ew6fq9Va1oHqQ46zJFM3CWBVHuG_AalaWtGRYEYMV1dAZtRklZbq9ddG1v00JAmSEL75OYVgHOzphjmvFuBaL8UNmjY9Y8yla", gradient: "from-rose-100 via-pink-50 to-light-surface-container", presetId: "skincare", style: "problem_solution" },
  { id: "promo", tag: "Promo 12.12", title: "PROMO 12.12", subtitle: "Fashion & OOTD", image: "https://lh3.googleusercontent.com/aida/ALJJyrCbJhNb3LVXGm6wTgAkwTrC1sm3SV5nlKYssi1G0-PzhST8yW-9Ca3-uH1Si_NIyT5ckL1I2vQI6gmrmYjIz7PBH1rdE0gb-epRKPkGz8gV7EvjHv2i1_qSutvgoEfp-b2zEC05wznhAJeBSA3GFpd9Dov7MQFK8HwidNnlqpxLFH9YnIrkWW1FlLUIMo-NwdTtUUMgd10AJNjOIePTxyoS96YgOieT5X1ZE-hBgp2-oHYf7jqln9kfhH8", gradient: "from-violet-100 via-fuchsia-50 to-light-surface-container", presetId: "fashion", style: "racun_shopee" },
];

export const GENERATION_STAGES = [
  { icon: "cloud_upload", label: "Mengunggah foto produk…" },
  { icon: "edit_note", label: "Menulis 5 hook TikTok…" },
  { icon: "face_retouching_natural", label: "Membuat foto AI influencer…" },
  { icon: "branding_watermark", label: "Menambahkan watermark…" },
];
