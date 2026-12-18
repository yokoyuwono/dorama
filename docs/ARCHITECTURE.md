# KilatAds AI — Architecture & Contracts

Next.js 16 (App Router, TypeScript, Tailwind v4) app converted from the Google Stitch screens in
`design/stitch/`. Product spec: `docs/PRD.md`.

## Run modes

| Variable | Local default | Production |
|---|---|---|
| `MOCK_MODE` | `true` — Gemini, fal.ai, TTS, Midtrans, OTP simulated | `false` |
| DB | SQLite via Drizzle (`lib/db`, `./data/kilatads.db`) | Supabase Postgres (`supabase/migrations/001_init.sql`) |
| `STORAGE_DRIVER` | `local` → `public/uploads` (temp) & `public/outputs`, served by `app/media/[...path]` at `/media/...` (Range support) | `r2` (`lib/r2.ts`) |
| `QUEUE_DRIVER` | `db` → in-process poller on `render_jobs` | `bullmq` (Redis) + `npm run worker` |
| `RATE_LIMIT_DRIVER` | `db` (`rate_limits` table) | `redis` |

`MOCK_DELAY_FACTOR` scales simulated latency (0 = instant).

## Folder ownership

| Area | Files |
|---|---|
| Shared foundation | `app/layout.tsx`, `app/globals.css`, `components/ui/*`, `components/layout/*`, `components/providers/*`, `lib/**` (except listed below), `config/*`, `app/api/{auth,me,checkout,webhooks,mock}/**`, `worker/index.ts`, `lib/queue/*` |
| Funnel (home → preview → checkout → pricing) | `app/page.tsx`, `app/preview/**`, `app/pricing/**`, `app/api/preview/**`, `components/{home,preview,checkout,pricing}/**`, `lib/media/watermark.ts` |
| Render (project page + worker pipeline) | `app/project/**`, `app/api/jobs/**`, `components/project/**`, `worker/pipeline/**`, `lib/services/{video,tts}.ts`, `lib/media/{ffmpeg,srt,audio}.ts`, `scripts/render-cli.ts`, `public/samples/**` |
| Account, affiliate & admin | `app/masuk/**`, `app/affiliate/**`, `app/admin/**`, `app/api/affiliate/**`, `app/api/admin/**`, `components/{credit,affiliate,admin,auth}/**`, `proxy.ts` |

## Design system

Tokens are defined in `app/globals.css` with the **same class names as the Stitch HTML**
(`bg-light-surface`, `text-light-muted`, `border-light-outline`, `bg-light-primary`, `bg-lime-soft`,
`p-gutter-md`, `gap-gutter-lg`, `text-display-lg`, `text-title-md`, `font-headline`, `rounded-md`,
`duration-state-change`, ...). Port Stitch markup almost 1:1 and replace `<span class="material-symbols-outlined">x</span>`
with `<Icon name="x" />`.

Shared components (`components/ui`): `Button`/`ButtonLink` (variants `primary` lime, `dark` black pill,
`outline`, `ghost`, `soft`, `danger`; `icon`, `iconRight`, `loading`), `Icon`, `Card` (`tone`), `Badge`
(`tone`), `Field`/`Input`/`Textarea`/`Select`, `Modal` (bottom sheet on mobile), `SegmentedToggle`,
`CopyButton`, `OtpInput`, `Spinner`. Helpers: `cn`, `formatRupiah`, `formatDate`, `timeAgo`,
`maskContact` (`lib/format.ts`), `api()` + `ApiError` (`lib/api-client.ts`).

Client hooks: `useSession()` → `{ user, loading, mockMode, refresh, setUser, logout }`,
`useToast()` → returns the `toast({ tone, title, description })` function, `useUI()` → `{ openCreditCheck }`.

## Pricing (config/pricing.json via lib/pricing.ts)

Actions: `free_preview` 0, `image_ad` 4, `video_hemat_5` 10, `video_hemat_10` 20, `video_pro_10` 65 credits.
Retail QRIS: `coba` Rp39.000/16, `hemat` Rp59.000/28, `pro` Rp99.000/75.
Annual: `pemula` (tripwire Rp19rb/bln), `starter`, `pro_annual`, `ultra` (credits per month).
Promo/referral = 10% off for `promoEligible` packages. Use `getPackage`, `getAction`, `listVideoActions`,
`quote`, `commissionFor`, `PRICING`.

## API contracts

All errors: `{ error: string, message: string, ...extra }` with an HTTP status.

### Foundation (done)
- `POST /api/auth/otp/request { contact }` → `{ ok, contact, channel, expiresInSec, devCode? }` (devCode only in mock)
- `POST /api/auth/otp/verify { contact, code, name? }` → `{ ok, user }` + session cookie
- `POST /api/auth/logout`
- `GET /api/me[?include=ledger]` → `{ user|null, mockMode, subscription, ledger? }`
- `POST /api/checkout { packageCode, contact, promoCode?, previewId?, dryRun? }` →
  `{ orderId, qrImage (data URL), qrString, expiresAt, pricing:{gross,discount,net,discountPct}, promo:{code,valid,kind,message}|null, package, mockMode }`.
  `dryRun:true` validates a promo code and returns pricing only. A `?ref=` cookie is applied automatically.
- `GET /api/checkout/:orderId` → `{ status: pending|settlement|expire|failed, creditsAdded, previewId, user }`.
  Poll every 2s; on `settlement` the browser that created the order is signed in automatically.
- `POST /api/mock/midtrans/pay { orderId }` (mock only) → simulates the customer paying the QRIS.
- `POST /api/webhooks/midtrans` — SHA-512 signature check (403), idempotent settlement, credits + ledger,
  subscription, affiliate commission (holding 5 days) and 90-day referral lock.
- Annual plans: no promo/referral discount (`promoEligible:false`); commission uses the plan's own
  `affiliateRate` (15%, Pemula 10%) instead of the affiliate tier. Credits reset every 30 days in
  `rollSubscriptionPeriods`: unused subscription credits expire (`subscription_expire`, usage counts
  against the subscription first), then the next month's credits are granted; 12 grants per year.
- First-order offer (`pricing.firstOrder`, code `perdana`): 1 Video Hemat 5 dtk for Rp 9.900, no promo
  discount, 0% commission (referral attribution is still recorded). `lib/first-order.ts` allows it only
  while neither the account nor the WhatsApp/email has a settled order; checkout answers 409
  `first_order_used` otherwise and the modal falls back to Paket Coba. `/api/me` exposes
  `firstOrderEligible` for the UI (home pill, preview price hint, checkout list, pricing banner).

### Funnel
- Demo ("Contoh Hasil"): `components/demo/data.ts` + files in `public/contoh/<slug>/` (concept, video,
  poster, srt). "Isi Contoh Otomatis" fills the form; while the brief and sample photo are untouched the
  CTA opens `/contoh/[slug]` (preview → simulated render → result) without upload, quota or payment.
  Replace the files with real renders once the AI APIs are live.
- `POST /api/preview` multipart `{ photo (jpg/png ≤5MB), productName, benefits, audience, style }` →
  `{ previewId }`; 429 `{ error:"preview_limit", resetAt }` after 1 preview / ip_hash / 24h.
- `GET /api/preview/:id` → `{ id, status, input, hooks:[{text,angle}], imageUrl (watermarked), productImageUrl, createdAt }`

### Render
- `POST /api/jobs/create { previewId?, action: "video_hemat_5"|"video_hemat_10"|"video_pro_10"|"image_ad", hookIndex?, simulateFailure? }` →
  `{ jobId }` | 401 `unauthorized` | 402 `{ error:"insufficient_credits", required, balance }` | 404.
- `GET /api/jobs/:id` → `{ id, status, progressStep (0..4), progressLabel, jobType, actionCode, creditsCharged, refunded, errorMessage, input, script, outputs:{ videoUrl?, imageUrl?, posterUrl?, srtUrl?, caption?, hashtags? }, createdAt, completedAt }`
- `GET /api/jobs` → current user's jobs (Proyek Saya)

### Account / affiliate / admin
- `POST /api/affiliate/click { code, path }` → sets 30-day `ref_code` cookie, records `referral_clicks`
- `GET /api/affiliate` → dashboard data; `POST /api/affiliate/join`; `POST /api/affiliate/withdraw`
- `POST /api/admin/autopilot` (admin) multipart up to 5 products → `{ batchId, jobIds }`; `GET /api/admin/autopilot`

### Owner dashboard (`/admin`, role `admin`; `ADMIN_EMAILS` in production)
Sub-nav: Ringkasan · Transaksi · Pengguna · Render · Affiliate (payouts) · Autopilot. Every route checks
`requireAdmin()` (`lib/admin/guard.ts`): 401 when logged out, 403 for non-admins.
- `GET /api/admin/overview?days=1|7|30|90` → revenue (gross, discount, net, QRIS fee `paymentFeePct`,
  commission, estimated AI cost = finished/failed renders × `estCostIdr`, gross profit), funnel, first-order promo,
  render counts, liabilities (outstanding credits, unpaid commission), per-package and per-WIB-day series.
- `GET /api/admin/transactions?status=&package=&q=&page=`
- `GET /api/admin/users?q=&page=`; `GET /api/admin/users/:id` (profile, ledger, orders, renders)
- `POST /api/admin/users/:id/credits { amount: ±int, note }` → ledger `admin_grant` / `admin_deduct`
  (409 when the balance is too small). Supabase: migration `003_admin_deduct.sql`.
- `GET /api/admin/jobs?kind=paid|preview|all&status=&page=`; `POST /api/admin/jobs/:id/retry` re-queues a failed
  job (already refunded once, never twice, so it is free for the buyer).
- **Saldo API** (`/admin/api`, `lib/providers.ts`, `config/providers.json`): every Gemini / fal.ai / ElevenLabs call
  records an estimated cost in `provider_usage` (mock calls flagged `mock`). Gemini and fal.ai have no balance API,
  so the owner enters the balance from the billing page at each top-up (`provider_balances`) and
  remaining = balance − usage since then. ElevenLabs is read live (`GET /v1/user/subscription`) when a key is set.
  Levels: low ≤ threshold, critical ≤ 25% of it. Low/critical shows a banner on every admin page and a dot on the
  menu and on "Dashboard" in the header. With `ALERT_WEBHOOK_URL`, one message per level (Slack, Discord or a Telegram
  sendMessage URL). `GET|POST /api/admin/providers`, `POST /api/admin/providers/test-alert`. Supabase: migration 004.

## Render pipeline

`render_jobs` row (status `queued`) → `enqueueRenderJob(id)` → worker claims it → `lib/queue/runner.ts`
calls `runPipeline(job)` from `worker/pipeline/index.ts`:

1. `step1-script.ts` Gemini JSON script (`lib/services/gemini.ts#generateVideoScript`)
2. `step2-image.ts` composition image (`lib/services/image.ts#composeProductImage`) — reuses the preview's clean image when available
3. `step3-video.ts` image-to-video (fal.ai MiniMax / Kling; mock = FFmpeg Ken Burns)
4. `step4-audio.ts` TTS mp3 + `ffprobe` duration + `.srt` (max 4 words/cue)
5. `step5-ffmpeg.ts` stitch video + voiceover + backsound (-22dB) + burned subtitles, 1080x1920

Progress: `setProgress(jobId, stage)` with stages 0 Skrip AI · 1 Foto Komposisi · 2 Render Video · 3 Audio & Subtitle.
Throw `RetryableError` for transient errors (1 automatic retry). Any final failure → `failed` + automatic
refund (`credit_ledger.reason = 'system_refund'`).

## Demo accounts (MOCK_MODE seed)

- `admin@kilatads.local` — admin, 500 credits
- `budi@kilatads.local` — affiliate `BUDI` with sample commissions
- `demo@kilatads.local` — 40 credits, referred by BUDI

Login with OTP; in mock mode the code is shown on screen.
