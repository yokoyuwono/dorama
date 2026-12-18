# KilatAds AI — AI UGC & Product Ads Studio Indonesia

Ubah 1 foto produk menjadi foto & video iklan UGC berbahasa Indonesia (hook TikTok/Shopee, AI influencer lokal,
voiceover, subtitle), bayar eceran pakai QRIS. Spesifikasi: [`docs/PRD.md`](docs/PRD.md) · Arsitektur & kontrak API:
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · Desain sumber (Google Stitch): [`design/stitch/`](design/stitch).

Stack: Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · SQLite + Drizzle (lokal) · sharp · FFmpeg.

## Mode Mock (default)

`MOCK_MODE=true` membuat seluruh flow berjalan 100% lokal tanpa API key: Gemini (hook & skrip), fal.ai (foto & video),
ElevenLabs (voiceover), Midtrans (QRIS), OTP WhatsApp/email, dan Cloudflare R2 disimulasikan dengan delay realistis.
Video hasil render tetap MP4 sungguhan (FFmpeg: gerakan kamera + voiceover + backsound −22 dB + subtitle 9:16).

| Lokal (sekarang) | Produksi (nanti) |
|---|---|
| SQLite `./data/kilatads.db` | Supabase Postgres — `supabase/migrations/001_init.sql` |
| Folder `public/uploads` & `public/outputs` (di-serve lewat `/media/...`) | Cloudflare R2 (`STORAGE_DRIVER=r2`) |
| Antrean = tabel `render_jobs` + worker polling di dalam server | Redis + BullMQ (`QUEUE_DRIVER=bullmq`, `npm run worker`) |
| Rate limit di tabel `rate_limits` | Redis (`RATE_LIMIT_DRIVER=redis`) |

Harga, kredit, paket & aturan affiliate ada di `config/pricing.json`; system prompt & kata terlarang di `config/prompts.json`.

## Menjalankan dengan Docker (disarankan)

```bash
docker compose up --build
```

Buka http://localhost:3000. Data (database, upload, hasil video) tersimpan di volume Docker `kilat-*`.
Image berbasis Ubuntu 24.04 + Node 22 dan sudah berisi FFmpeg (libass), espeak-ng (voiceover simulasi bahasa Indonesia)
dan font DejaVu. Kalau jaringanmu memakai proxy TLS perusahaan, taruh sertifikat CA (`*.crt`) di `docker/certs/` sebelum build.
Untuk antrean ala produksi (Redis + BullMQ + worker terpisah):

```bash
QUEUE_DRIVER=bullmq RATE_LIMIT_DRIVER=redis WORKER_INPROCESS=false docker compose --profile bullmq up --build
```

## Menjalankan tanpa Docker (`npm run dev`)

Butuh Node.js 22 dan FFmpeg di PATH (opsional `espeak-ng` untuk suara voiceover simulasi; tanpa itu voiceover-nya hening).

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

Buka http://localhost:3000. Database SQLite dibuat & diisi data demo otomatis saat request pertama.

Perintah lain:

```bash
npm run build && npm start
```

```bash
npm run render:test -- ./foto-produk.jpg --action video_hemat_10
```

(`render:test` = uji pipeline 5 langkah lewat terminal: 1 foto → 1 MP4.)

## Akun demo (mode mock)

Login lewat OTP — di mode mock kode OTP ditampilkan di layar.

| Email | Isi |
|---|---|
| `admin@kilatads.local` | role admin, 500 kredit → `/admin/autopilot` |
| `budi@kilatads.local` | affiliate kode `BUDI` dengan komisi contoh → `/affiliate` |
| `demo@kilatads.local` | 40 kredit, direferensikan BUDI |

Kode promo contoh: `KILAT10` (diskon 10%), atau kode referral `BUDI` / link `/?ref=BUDI`.

## Flow end-to-end untuk dicoba

1. `/` → isi produk + upload foto (atau "Coba Foto Contoh") → **Buat Preview Gratis** (1x / 24 jam per IP).
2. `/preview/[id]` → pilih hook → **Render Video Sekarang** → modal checkout QRIS (WA/email wajib, kode promo 10%).
3. Klik **Simulasi Bayar QRIS (Mode Mock)** → webhook Midtrans ber-signature SHA-512 dikirim ke `/api/webhooks/midtrans`
   → kredit masuk, login otomatis, render dimulai.
4. `/project/[id]` → progress 4 tahap → player 9:16, Download MP4, Copy Caption. Link "Simulasi render gagal" mendemokan
   auto-retry 1x lalu refund kredit otomatis.
5. `/pricing` (eceran vs tahunan), `/affiliate` (komisi, Tarik Saldo), header **Cek Kredit** (OTP 4 digit → riwayat),
   `/admin/autopilot` (batch hingga 5 produk).

## Struktur

```
app/                 halaman + API routes (App Router)
components/          ui/ (design system), layout/, providers/, + per fitur
config/              pricing.json, prompts.json
lib/                 db (Drizzle/SQLite), auth, credits, affiliate, payments, midtrans, storage, queue, services (AI)
worker/              index.ts (worker standalone) + pipeline/step1..step5
supabase/migrations/ 001_init.sql (Postgres produksi)
drizzle/             migrasi SQLite lokal
```
