# PRD: AI UGC & Product Ads Studio Indonesia (MVP + Autopilot + Affiliate)

Dokumen ini adalah spesifikasi teknis lengkap (*vibecoding-ready*) untuk dieksekusi di **Claude Code**, terstruktur menjadi 7 bagian utama mulai dari gambaran bisnis hingga skema database dan *tech stack*.

---

## 1. Overview
* **Nama Proyek:** `[Nama Brand / Studio]` (Web Micro-Tool AI UGC Ads Indonesia)
* **Visi Produk:** Platform web *pay-as-you-go* berbasis QRIS yang memungkinkan UMKM, *seller* TikTok/Shopee, dan agensi di Indonesia mengubah 1 foto produk menjadi foto & video iklan UGC berbahasa Indonesia natural (lengkap dengan AI Influencer lokal, *voiceover*, dan *auto-subtitle*) dalam hitungan menit tanpa perlu keahlian *prompting* atau kartu kredit USD.
* **Target Pengguna & Peran:**
  * **UMKM & Seller Marketplace (`user`):** Mencoba *Free Preview* tanpa login, membeli kredit eceran QRIS atau langganan tahunan, lalu mengunduh aset iklan siap tayang.
  * **Affiliator (`affiliate`):** Mempromosikan *tool* menggunakan kode referral (`?ref=KODE`), memberi diskon 10% kepada pembeli, dan menerima komisi 20%–30% dengan pencairan mingguan.
  * **Operator Internal (`admin`):** Menggunakan *Batch Autopilot Mode* untuk memproduksi *showcase* B2B dan konten *build-in-public* harian secara massal.
* **Model Bisnis & Kalibrasi Kredit (Anti-Boncos):**
  * **Patokan Mutlak:** `1 Kredit = Batas Maksimal Modal API Rp 400` (kurs acuan Rp 18.400/USD).
  * **Bobot Aksi:**
    * *Free Preview:* `0 Kredit` (5 *hook* teks + 1 gambar ber-watermark; maks 1x/IP/24 jam).
    * *1 Foto Iklan Produk (`Nano Banana 2`):* `4 Kredit` (modal ~Rp 1.472).
    * *1 Video Hemat 5 detik 768p (`MiniMax H3 Max Turbo`):* `10 Kredit` (modal ~Rp 3.680).
    * *1 Video Hemat 10 detik 768p (`MiniMax H3 Max Turbo`):* `20 Kredit` (modal ~Rp 7.360).
    * *1 Video Pro 10 detik 1080p (`Kling V3 Turbo Pro`):* `65 Kredit` (modal ~Rp 25.760).
  * **Daftar Paket:**
    * *Eceran QRIS:* Paket Coba Rp 39.000 (`16 Kredit`), Video Hemat Rp 59.000 (`28 Kredit`), Video Pro Rp 99.000 (`75 Kredit`).
    * *Tahunan (Kredit Reset Bulanan, Diskon hingga 75%):* Tripwire Rp 19.000/bln (`30 Kredit/bln`, bayar Rp 228rb/thn), Starter Rp 99.000/bln (`150 Kredit/bln`, anchor Rp 199rb, diskon 50%), Pro Rp 199.000/bln (`350 Kredit/bln`, anchor Rp 599rb, diskon 67%), Ultra/Agency Rp 499.000/bln (`900 Kredit/bln`, anchor Rp 1,999jt, diskon 75%).

---

## 2. Requirement

### A. Functional Requirements
1. Sistem wajib menyediakan halaman *Free Preview* tanpa mewajibkan login agar pengguna bisa langsung menguji kualitas *hook* dan 1 foto konsep.
2. Sistem wajib memproses pembayaran QRIS dan metode lokal melalui Midtrans dengan verifikasi *webhook* `signature_key` SHA-512 dan idempotensi transaksi.
3. Sistem wajib memotong saldo kredit menggunakan *atomic database update* sebelum tugas masuk ke antrean render, serta melakukan *auto-refund* kredit jika proses render gagal permanen.
4. Worker latar belakang wajib mampu menjalankan *pipeline* 5 langkah secara berurutan: `Gemini (JSON Script) -> fal.ai Image -> fal.ai Video -> TTS + SRT -> FFmpeg Stitch (9:16)`.
5. Sistem wajib mencatat atribusi *affiliate* (`?ref=KODE`) selama 90 hari pada user dan menghitung komisi otomatis saat status transaksi menjadi `settlement`.
6. Sistem wajib menyediakan halaman `/admin/autopilot` untuk memproses unggahan massal hingga 5 produk sekaligus.

### B. Non-Functional & Security Requirements
1. **Keamanan Webhook & Anti-Double-Click:** Tolak `POST /api/webhooks/midtrans` dengan HTTP `403` jika `SHA512(order_id + status_code + gross_amount + MIDTRANS_SERVER_KEY)` tidak valid; cegah *race condition* kredit dengan `UPDATE ... WHERE credits >= cost`.
2. **Rate Limiting & Anti-Spam:** Batasi *Free Preview* maksimal 1 permintaan per 24 jam per `ip_hash` menggunakan Redis; blokir *self-referral* jika WA/email/IP pembeli sama dengan pemilik kode *affiliate*.
3. **Cost Guardrail:** Wajib mengatur *Hard Spending Limit* harian di dashboard `fal.ai`, dan mengaktifkan *Object Lifecycle Rule* di Cloudflare R2 (hapus `temp/` dalam 24 jam, hapus `outputs/` dalam 7 hari).
4. **Resiliensi & Timeout:** Proses render video harus berjalan *asynchronous* di Redis + BullMQ Worker dengan maksimal 1x *auto-retry* pada error jaringan API.
5. **Keterpisahan Konfigurasi:** Seluruh *system prompt* dan aturan harga/kredit harus disimpan di `config/prompts.json` dan `config/pricing.json` agar dapat diubah tanpa menyentuh logika kode.

---

## 3. Core Features

1. **Free Hook & Product Image Preview (`/`)**
   * Unggah 1 foto produk (`.jpg`/`.png`, maks 5 MB), input nama produk, keunggulan utama, target audiens, dan pilih gaya bahasa (`Racun Shopee`, `Review Jujur`, `Problem-Solution`).
   * Menghasilkan 5 skrip *hook* TikTok/Shopee yang aman dari kata terlarang iklan + 1 gambar komposisi AI Influencer lokal ber-watermark tipis.
2. **Product-to-UGC Video Studio (`/project/[id]`)**
   * Mengubah foto produk menjadi video vertikal `1080x1920` (`9:16`) berdurasi 5–10 detik dengan pilihan mode **Hemat (768p)** atau **Pro (1080p)**.
   * Otomatis menyertakan *voiceover* bahasa Indonesia natural, musik latar tipis (`-22dB`), dan *burn-in subtitle* gaya TikTok yang kontras.
   * Menampilkan *progress bar* tahapan (*Skrip AI → Foto Komposisi → Render Video → Audio & Subtitle*) via *polling*.
3. **Retail QRIS & Annual Subscription Checkout (`/pricing`)**
   * Toggle antara **Paket Eceran (QRIS)** dan **Langganan Tahunan (Diskon s/d 75%)** plus banner *Tripwire* Rp 19rb/bln.
   * Mendukung input kode promo/referral untuk diskon 10% pada paket reguler/tahunan.
4. **Affiliate Partner Engine (`/affiliate`)**
   * Tautan referral unik (`?ref=KODE`), *cookie tracking* 30 hari, penguncian atribusi user selama 90 hari (*repeat order* tetap terhitung), masa *holding* komisi 5 hari, dan tombol pengajuan *withdraw* mingguan (min. Rp 50.000 ke Bank/E-Wallet).
5. **Admin Batch Autopilot (`/admin/autopilot`)**
   * Halaman khusus `role = 'admin'` untuk mengunggah hingga 5 produk sekaligus (atau file CSV) dan memicu antrean render otomatis guna memproduksi stok *showcase* B2B dan konten harian.

---

## 4. User Flow

### A. Flow Free Preview hingga Pembayaran QRIS
1. User membuka halaman `/` → mengisi form produk & mengunggah foto → klik **"Buat Preview Gratis Sekarang"**.
2. `POST /api/preview` memeriksa *rate limit* Redis (`ip_hash`) → mengunggah foto ke R2 `temp/` → memanggil Gemini Flash-Lite (5 *hook* + 1 *prompt* gambar) → memanggil fal.ai `Nano Banana 2` → menempelkan *watermark* via `sharp` → mengembalikan hasil ke layar kanan.
3. User klik **"Render Video Sekarang"** → diarahkan ke modal pilih paket atau `/pricing` → memasukkan WhatsApp/email → `POST /api/checkout` membuat record `transactions` (`pending`) dan memunculkan QRIS Midtrans.
4. User membayar QRIS → Midtrans mengirim *webhook* ke `POST /api/webhooks/midtrans` → sistem memverifikasi `signature_key` → mengubah status ke `settlement`, menambah `users.credits`, mencatat `credit_ledger`, dan mencatat komisi *affiliate* (jika valid).

### B. Flow Produksi Video & Auto-Refund
1. User klik **"Mulai Render Video"** → `POST /api/jobs/create` memverifikasi sesi (OTP/Magic Link) → mengeksekusi *atomic decrement* `users.credits` → mencatat `render_jobs` (`queued`) → mendorong job ke **BullMQ**.
2. **BullMQ Worker** mengeksekusi 5 tahap berurutan:
   * *Step 1:* Gemini Flash-Lite menghasilkan JSON (`hook_text`, `voiceover_script`, `scene_1_image_prompt`, `video_motion_prompt`).
   * *Step 2:* fal.ai `Nano Banana 2` menempatkan produk asli di tangan/latar AI Influencer lokal dengan instruksi menjaga label/teks kemasan tetap utuh.
   * *Step 3:* fal.ai `MiniMax H3 Max Turbo` (768p) atau `Kling V3 Turbo Pro` (1080p) menganimasikan gambar dengan gerakan kamera halus agar kemasan tidak meleleh.
   * *Step 4:* ElevenLabs / Google Cloud TTS merender *voiceover* `.mp3`; `ffprobe` membaca durasi aktual; generator membuat file `.srt` (maks 3–4 kata per layar).
   * *Step 5:* FFmpeg menggabungkan video, audio, *backsound*, dan *burn-in subtitle* `9:16` → unggah MP4 ke R2 `outputs/` → update `render_jobs` menjadi `completed`.
3. Jika gagal setelah 1x *retry*, Worker mengubah status ke `failed` dan otomatis mengembalikan kredit ke user (`reason = 'system_refund'`).

### C. Flow Affiliate & Withdraw
1. Pengunjung membuka `/?ref=BUDI` → cookie `ref_code=BUDI` tersimpan 30 hari.
2. Saat transaksi pertama berstatus `settlement`, `users.referred_by_code` dikunci ke `BUDI` selama 90 hari (`referral_locked_until`).
3. Komisi (20%–30% dari `net_amount`) masuk ke tabel `commissions` berstatus `holding` dan otomatis menjadi `available` setelah 5 hari.
4. Affiliator login ke `/affiliate` dan menekan **"Tarik Saldo"** (jika `>= Rp 50.000`) untuk dicairkan admin setiap hari Jumat.

---

## 5. Architecture

### A. Alur Sistem & Komunikasi Antar Komponen

```text
[Browser User]
   │
   ├─► (1) HTTP Request ──► [Next.js App Router & API Routes]
   │                              │
   │                              ├──► [Redis] (Rate Limit & BullMQ Queue)
   │                              ├──► [Supabase PostgreSQL] (Users, Ledger, Jobs, Affiliates)
   │                              └──► [Midtrans API] ──(Webhook SHA-512)──► [/api/webhooks/midtrans]
   │
   └─► (2) Polling / Download ◄── [Cloudflare R2] (Temp Images & Final MP4 Signed URLs)
                                        ▲
[VPS Worker (Node.js + BullMQ)] ────────┘
   ├──► Step 1: Google Gemini Flash-Lite API (JSON Script & Prompts)
   ├──► Step 2: fal.ai API (Nano Banana 2 Image Composition)
   ├──► Step 3: fal.ai API (MiniMax H3 / Kling V3 Image-to-Video)
   ├──► Step 4: ElevenLabs / Google TTS API (Voiceover MP3 + SRT)
   └──► Step 5: FFmpeg CLI (Video + Audio + Subtitle 9:16 Assembly)
```

### B. Struktur Direktori Proyek

```text
/
├── app/
│   ├── page.tsx
│   ├── pricing/page.tsx
│   ├── project/[id]/page.tsx
│   ├── affiliate/page.tsx
│   ├── admin/autopilot/page.tsx
│   └── api/
│       ├── preview/route.ts
│       ├── checkout/route.ts
│       ├── webhooks/midtrans/route.ts
│       ├── jobs/create/route.ts
│       ├── jobs/[id]/route.ts
│       └── affiliate/withdraw/route.ts
├── worker/
│   ├── index.ts
│   └── pipeline/
│       ├── step1-script.ts
│       ├── step2-image.ts
│       ├── step3-video.ts
│       ├── step4-audio.ts
│       └── step5-ffmpeg.ts
├── config/
│   ├── prompts.json
│   └── pricing.json
├── lib/
│   ├── supabase.ts
│   ├── r2.ts
│   ├── fal.ts
│   └── midtrans.ts
└── supabase/migrations/001_init.sql
```

---

## 6. Database Schema

```sql
-- 1. Users
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE,
  whatsapp TEXT UNIQUE,
  role TEXT NOT NULL DEFAULT 'user', -- 'user' | 'admin'
  credits INTEGER NOT NULL DEFAULT 0,
  referred_by_code TEXT,
  referral_locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Credit Ledger (Audit Trail Wajib)
CREATE TABLE credit_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) NOT NULL,
  amount INTEGER NOT NULL, -- positif = topup/refund, negatif = pemakaian
  reason TEXT NOT NULL, -- 'topup_qris' | 'render_video' | 'system_refund' | 'admin_grant'
  reference_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Transactions (Midtrans)
CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT UNIQUE NOT NULL,
  user_id UUID REFERENCES users(id) NOT NULL,
  package_code TEXT NOT NULL,
  gross_amount INTEGER NOT NULL,
  net_amount INTEGER NOT NULL,
  promo_code TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'settlement' | 'expire' | 'failed'
  midtrans_payload JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);

-- 4. Render Jobs
CREATE TABLE render_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  ip_hash TEXT,
  job_type TEXT NOT NULL, -- 'free_preview' | 'image_pack' | 'video_hemat' | 'video_pro'
  status TEXT NOT NULL DEFAULT 'queued', -- 'queued' | 'processing' | 'completed' | 'failed'
  credits_charged INTEGER NOT NULL DEFAULT 0,
  input_data JSONB NOT NULL,
  script_output JSONB,
  output_urls JSONB,
  error_message TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- 5. Affiliates & Commissions
CREATE TABLE affiliates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) UNIQUE NOT NULL,
  code TEXT UNIQUE NOT NULL,
  tier TEXT NOT NULL DEFAULT 'general', -- 'general' (20-25%) | 'partner' (30%)
  payout_bank TEXT,
  payout_account TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID REFERENCES affiliates(id) NOT NULL,
  transaction_id UUID REFERENCES transactions(id) UNIQUE NOT NULL,
  commission_amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'holding', -- 'holding' (5 hari) | 'available' | 'paid'
  available_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 7. Tech Stack & Eksekusi Vibecoding

### A. Daftar Teknologi & Layanan
* **Frontend & Backend API:** Next.js (App Router), TypeScript, Tailwind CSS, `sharp` (watermarking preview).
* **Database & Auth:** Supabase (PostgreSQL + Auth Magic Link / WhatsApp OTP).
* **Queue & Worker:** Redis + BullMQ di VPS Node.js + **FFmpeg** CLI.
* **AI Services:** Google Gemini 2.5/3.1 Flash-Lite API, fal.ai API (`Nano Banana 2`, `MiniMax H3 Max Turbo`, `Kling V3 Turbo Pro`), ElevenLabs / Google Cloud TTS.
* **Storage & Payment:** Cloudflare R2 (S3-compatible) + Midtrans (QRIS 0,7%).

### B. Environment Variables (`.env.example`)

```env
NEXT_PUBLIC_APP_URL=https://domainkamu.com
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

REDIS_URL=redis://localhost:6379

GEMINI_API_KEY=
FAL_KEY=
ELEVENLABS_API_KEY=

R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=

MIDTRANS_SERVER_KEY=
NEXT_PUBLIC_MIDTRANS_CLIENT_KEY=
MIDTRANS_IS_PRODUCTION=false
```

### C. Urutan Perintah Vibecoding di Claude Code
1. **Tahap 1 (Database & Core Config):** *"Baca PRD.md. Setup proyek Next.js + Tailwind + TypeScript, buat migrasi SQL Supabase, dan pisahkan file config/prompts.json serta config/pricing.json."*
2. **Tahap 2 (Worker Pipeline):** *"Bangun BullMQ worker lengkap di folder /worker untuk Step 1 sampai Step 5 (Gemini -> fal.ai -> TTS -> FFmpeg). Pastikan ada CLI test script untuk menguji 1 foto produk menjadi 1 video MP4 jadi lewat terminal."*
3. **Tahap 3 (Frontend & Midtrans):** *"Bangun halaman utama Free Preview dengan rate limit Redis, halaman Pricing, integrasi Midtrans QRIS lengkap dengan verifikasi signature SHA-512, dan atomic credit deduction."*
4. **Tahap 4 (Affiliate & Admin Autopilot):** *"Tambahkan tracking ?ref= 90 hari, halaman /affiliate, dan halaman /admin/autopilot untuk batch render."*
