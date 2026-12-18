"use client";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Field, Input } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { useSession, type SessionUser } from "@/components/providers/SessionProvider";
import { api, ApiError } from "@/lib/api-client";
import { parseContact } from "@/lib/contact";
import { quote } from "@/lib/pricing";
import { cn, formatRupiah } from "@/lib/format";
import { FIRST_ORDER } from "@/lib/pricing";
import { RETAIL_CODES, packageView, type PackageView } from "./packages";

export type CheckoutPreview = {
  id: string;
  productName: string;
  imageUrl?: string | null;
  /** e.g. "Hook #1 • Video Hemat 5 detik" */
  detail?: string;
};

export type CheckoutPaidResult = {
  orderId: string;
  packageCode: string;
  creditsAdded: number;
  previewId: string | null;
  user: SessionUser | null;
};

type Pricing = { gross: number; discount: number; net: number; discountPct: number };
type PromoStatus = { code: string; valid: boolean; kind: "promo" | "referral" | null; message: string } | null;
type DryRunResponse = { ok: boolean; pricing: Pricing; promo: PromoStatus };
type CheckoutResponse = DryRunResponse & {
  orderId: string;
  qrImage: string;
  qrString: string;
  expiresAt: string;
  mockMode: boolean;
};
type StatusResponse = {
  orderId: string;
  status: "pending" | "settlement" | "expire" | "failed";
  creditsAdded: number;
  previewId: string | null;
  user: SessionUser | null;
};

type Props = {
  open: boolean;
  onClose: () => void;
  initialPackageCode?: string;
  /** packages offered in the selector (default: retail QRIS packages) */
  packageCodes?: string[];
  /** product context from the preview screen (thumbnail + name in the order summary) */
  preview?: CheckoutPreview | null;
  /** called once after settlement (session is already refreshed) */
  onPaid?: (r: CheckoutPaidResult) => void;
};

/** Checkout QRIS Kilat — package → contact → promo → QRIS → polling → success. */
export function CheckoutModal(props: Props) {
  return (
    <Modal open={props.open} onClose={props.onClose} size="xl" title="Checkout">
      {props.open ? <CheckoutBody {...props} /> : null}
    </Modal>
  );
}

type Step = "form" | "qris" | "success" | "expired";

function CheckoutBody({ onClose, initialPackageCode, packageCodes, preview, onPaid }: Props) {
  const { user, mockMode, refresh, setUser, firstOrderEligible } = useSession();
  // The first-order offer leads the default list while open; the server has the last word per contact.
  const [offerClosed, setOfferClosed] = useState<string | null>(null);
  const showOffer = !packageCodes?.length && firstOrderEligible && !offerClosed;
  const codes = useMemo(
    () => (packageCodes?.length ? packageCodes : showOffer ? [FIRST_ORDER.code, ...RETAIL_CODES] : RETAIL_CODES).filter((c) => packageView(c)),
    [packageCodes, showOffer],
  );
  const packages = useMemo(() => codes.map((c) => packageView(c)!) as PackageView[], [codes]);

  const [step, setStep] = useState<Step>("form");
  const [pkgCode, setPkgCode] = useState(() => (initialPackageCode && codes.includes(initialPackageCode) ? initialPackageCode : (packages.find((p) => p.highlight) ?? packages[0]).code));
  const [contact, setContact] = useState(() => user?.whatsapp || user?.email || "");
  const [contactTouched, setContactTouched] = useState(false);
  const [contactHint, setContactHint] = useState<string | null>(null);
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoStatus, setPromoStatus] = useState<PromoStatus>(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoOpen, setPromoOpen] = useState(false);
  const [server, setServer] = useState<{ key: string; pricing: Pricing; promo: PromoStatus } | null>(null);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [order, setOrder] = useState<CheckoutResponse | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [checking, setChecking] = useState(false);
  const [mockPaying, setMockPaying] = useState(false);
  const [paid, setPaid] = useState<CheckoutPaidResult | null>(null);
  const paidCalled = useRef(false);
  const pollBusy = useRef(false);
  const ids = { contact: useId(), promo: useId() };
  const contactRef = useRef<HTMLInputElement>(null);

  // The contact is the only required input — focus it when empty (after Modal's own autofocus).
  useEffect(() => {
    if (contactRef.current?.value) return;
    const t = setTimeout(() => contactRef.current?.focus(), 80);
    return () => clearTimeout(t);
  }, []);

  const pkg = packages.find((p) => p.code === pkgCode) ?? packages[0];

  /** Server said the offer is used up for this buyer: drop it and fall back to the cheapest package. */
  const closeOffer = useCallback((message: string) => {
    setOfferClosed(message);
    setPkgCode((c) => (c === FIRST_ORDER.code ? RETAIL_CODES[0] : c));
  }, []);
  const parsedContact = parseContact(contact);
  const contactError = contactHint ?? (contactTouched && !parsedContact ? (contact.trim() ? "Format belum valid. Contoh: 0812xxxxxxx atau nama@toko.id" : "WhatsApp atau email wajib diisi untuk link download & bukti bayar.") : null);

  // Pricing: server dry run (knows promo + ?ref= cookie) or local quote as fallback.
  const quoteKey = `${pkgCode}|${parsedContact?.value ?? ""}|${appliedPromo ?? ""}`;
  const pricing: Pricing = useMemo(() => {
    if (server && server.key === quoteKey) return server.pricing;
    const q = quote(pkgCode, false)!;
    return { gross: q.pkg.grossAmount, discount: 0, net: q.netAmount, discountPct: 0 };
  }, [server, quoteKey, pkgCode]);
  const activePromo = server && server.key === quoteKey ? server.promo : null;

  const dryRun = useCallback(
    async (code: string, contactValue: string, promo: string | null) => {
      const r = await api<DryRunResponse>("/api/checkout", {
        body: { packageCode: code, contact: contactValue, promoCode: promo ?? undefined, previewId: preview?.id ?? null, dryRun: true },
      });
      setServer({ key: `${code}|${contactValue}|${promo ?? ""}`, pricing: r.pricing, promo: r.promo });
      return r;
    },
    [preview?.id],
  );

  // Re-price when package / contact / promo change (debounced).
  const contactValue = parsedContact?.value ?? null;
  useEffect(() => {
    if (step !== "form" || !contactValue) return;
    const t = setTimeout(() => {
      dryRun(pkgCode, contactValue, appliedPromo).catch((e) => {
        if (e instanceof ApiError && e.code === "first_order_used") closeOffer(e.message);
      });
    }, 350);
    return () => clearTimeout(t);
  }, [pkgCode, contactValue, appliedPromo, step, dryRun, closeOffer]);

  async function applyPromo() {
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    if (!parsedContact) {
      setContactTouched(true);
      setContactHint("Isi WhatsApp / email dulu, lalu pakai kode promo.");
      return;
    }
    setPromoLoading(true);
    try {
      const r = await dryRun(pkgCode, parsedContact.value, code);
      setPromoStatus(r.promo);
      setAppliedPromo(r.promo?.valid ? code : null);
      if (!r.promo?.valid) setServer(null);
    } catch (e) {
      setPromoStatus({ code, valid: false, kind: null, message: e instanceof ApiError ? e.message : "Gagal mengecek kode. Coba lagi." });
    } finally {
      setPromoLoading(false);
    }
  }

  function removePromo() {
    setAppliedPromo(null);
    setPromoStatus(null);
    setPromoInput("");
  }

  async function pay() {
    setContactTouched(true);
    setPayError(null);
    if (!parsedContact) return;
    setPaying(true);
    try {
      const r = await api<CheckoutResponse>("/api/checkout", {
        body: { packageCode: pkgCode, contact: parsedContact.value, promoCode: appliedPromo ?? undefined, previewId: preview?.id ?? null },
      });
      setOrder(r);
      setServer({ key: quoteKey, pricing: r.pricing, promo: r.promo });
      setNow(Date.now());
      setStep("qris");
    } catch (e) {
      if (e instanceof ApiError && e.code === "invalid_contact") setContactHint(e.message);
      else if (e instanceof ApiError && e.code === "first_order_used") closeOffer(e.message);
      else setPayError(e instanceof ApiError ? e.message : "Gagal membuat QRIS. Periksa koneksi lalu coba lagi.");
    } finally {
      setPaying(false);
    }
  }

  const previewId = preview?.id ?? null;
  const checkStatus = useCallback(async () => {
    if (!order || pollBusy.current) return;
    pollBusy.current = true;
    try {
      const r = await api<StatusResponse>(`/api/checkout/${order.orderId}`);
      if (r.status === "settlement") {
        let u = r.user;
        if (u) setUser(u);
        else u = await refresh();
        setPaid({ orderId: r.orderId, packageCode: pkgCode, creditsAdded: r.creditsAdded, previewId: r.previewId ?? previewId, user: u });
        setStep("success");
      } else if (r.status === "expire" || r.status === "failed") {
        setStep("expired");
      }
    } catch {
      /* transient — next poll retries */
    } finally {
      pollBusy.current = false;
    }
  }, [order, pkgCode, previewId, refresh, setUser]);

  // Poll every 2s + tick the countdown while the QR is shown.
  useEffect(() => {
    if (step !== "qris" || !order) return;
    const expiresAt = new Date(order.expiresAt).getTime();
    const tick = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= expiresAt) setStep("expired");
    }, 1000);
    const poll = setInterval(checkStatus, 2000);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [step, order, checkStatus]);

  // Hand over to the caller shortly after the success state is shown.
  const finish = useCallback(() => {
    if (!paid || paidCalled.current) return;
    paidCalled.current = true;
    if (onPaid) onPaid(paid);
    else onClose();
  }, [paid, onPaid, onClose]);
  useEffect(() => {
    if (step !== "success" || !onPaid) return;
    const t = setTimeout(finish, 1800);
    return () => clearTimeout(t);
  }, [step, onPaid, finish]);

  async function manualCheck() {
    setChecking(true);
    await checkStatus();
    setTimeout(() => setChecking(false), 600);
  }

  async function simulatePay() {
    if (!order) return;
    setMockPaying(true);
    try {
      await api("/api/mock/midtrans/pay", { body: { orderId: order.orderId } });
      await checkStatus();
    } catch (e) {
      setPayError(e instanceof ApiError ? e.message : "Simulasi pembayaran gagal.");
    } finally {
      setMockPaying(false);
    }
  }

  function newQr() {
    setOrder(null);
    setStep("form");
    void pay();
  }

  const remainingMs = order ? Math.max(0, new Date(order.expiresAt).getTime() - now) : 0;
  const mm = String(Math.floor(remainingMs / 60000)).padStart(2, "0");
  const ss = String(Math.floor((remainingMs % 60000) / 1000)).padStart(2, "0");
  const locked = step !== "form";
  const isMock = order?.mockMode ?? mockMode;

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg pt-gutter-xs">
      {/* Left: order summary & package choice */}
      <div className={cn("md:col-span-6 flex-col gap-gutter-md", locked ? "hidden md:flex" : "flex")}>
        {user ? (
          <span className="self-start inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-card border border-light-outline font-label text-label-sm text-light-muted tabular-nums">
            <Icon name="toll" className="text-body-sm" />
            Saldo: {user.credits} kredit
          </span>
        ) : null}

        {preview ? (
          <div className="bg-light-surface-card border border-light-outline rounded-md p-gutter-md flex items-center gap-gutter-md">
            {preview.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview.imageUrl} alt={preview.productName} className="w-11 h-14 rounded object-cover border border-light-outline shrink-0 bg-light-surface-container" />
            ) : (
              <span className="w-11 h-14 rounded border border-light-outline bg-lime-soft inline-flex items-center justify-center shrink-0">
                <Icon name="inventory_2" className="text-title-lg text-light-on-primary-container" />
              </span>
            )}
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-md text-light-on-surface truncate">{preview.productName}</span>
              <span className="font-body text-body-sm text-light-muted truncate">{preview.detail ?? "Dari hasil Free Preview"}</span>
            </div>
          </div>
        ) : null}

        <fieldset disabled={locked} className="flex flex-col gap-gutter-sm min-w-0">
          <legend className="font-label text-label-md text-light-on-surface mb-gutter-sm">Pilih Paket</legend>
          <div role="radiogroup" aria-label="Pilih paket" className="flex flex-col gap-gutter-sm">
            {packages.map((p) => {
              const active = p.code === pkgCode;
              return (
                <button
                  key={p.code}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPkgCode(p.code)}
                  className={cn(
                    "text-left rounded-md p-gutter-md flex items-start justify-between gap-gutter-sm transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary disabled:cursor-default",
                    active ? "bg-light-surface border-2 border-lime-hover" : "bg-light-surface-card border border-light-outline hover:border-light-outline-strong m-px",
                  )}
                >
                  <span className="flex items-start gap-gutter-sm min-w-0">
                    <span className={cn("mt-1 w-4 h-4 rounded-full border-2 shrink-0 inline-flex items-center justify-center", active ? "border-light-secondary" : "border-light-outline-strong")}>
                      {active ? <span className="w-2 h-2 rounded-full bg-light-secondary" /> : null}
                    </span>
                    <span className="flex flex-col gap-0.5 min-w-0">
                      <span className="flex flex-wrap items-center gap-gutter-xs">
                        <span className="font-headline text-title-md text-light-on-surface">{p.name}</span>
                        <span className={cn("px-2 py-0.5 rounded-full font-label text-label-sm", p.tier.startsWith("Pro") ? "bg-light-secondary text-light-on-secondary" : "bg-lime-soft text-light-on-primary-container")}>{p.tier}</span>
                        {p.badge ? <span className="px-2 py-0.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm">{p.badge}</span> : null}
                      </span>
                      <span className="font-body text-body-sm text-light-muted">{p.subLabel}</span>
                    </span>
                  </span>
                  <span className="flex flex-col items-end shrink-0">
                    {p.compareAtLabel ? <span className="font-body text-body-sm text-light-muted line-through tabular-nums">{p.compareAtLabel}</span> : null}
                    <span className="font-headline text-title-md text-light-on-surface tabular-nums">{p.priceLabel}</span>
                    {p.priceSuffix ? <span className="font-body text-body-sm text-light-muted">{p.priceSuffix}</span> : null}
                  </span>
                </button>
              );
            })}
          </div>
          {offerClosed ? (
            <p role="status" className="font-body text-body-sm text-light-muted">
              {offerClosed}
            </p>
          ) : null}

          <Field label="WhatsApp atau Email (untuk kirim video)" htmlFor={ids.contact} required error={contactError} className="mt-gutter-xs">
            <Input
              id={ids.contact}
              type="text"
              inputMode="email"
              autoComplete="email"
              placeholder="0812-3456-7890 atau nama@toko.id"
              value={contact}
              aria-invalid={contactError ? true : undefined}
              aria-required
              ref={contactRef}
              onChange={(e) => {
                setContact(e.target.value);
                setContactHint(null);
              }}
              onBlur={() => setContactTouched(true)}
            />
          </Field>

          {promoOpen || appliedPromo || promoStatus || activePromo ? (
            <>
            <Field
              label="Kode Promo / Referral"
              htmlFor={ids.promo}
              hint={pkg.promoEligible ? undefined : "Paket ini sudah harga spesial, tanpa kode promo."}
            >
              {appliedPromo ? (
                <div className="flex items-center justify-between gap-gutter-sm rounded-md border border-lime-hover/60 bg-lime-soft px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-1.5 font-label text-label-md text-light-on-primary-container">
                    <Icon name="local_offer" className="text-[18px]" />
                    {appliedPromo}
                  </span>
                  <button type="button" onClick={removePromo} className="font-label text-label-sm text-light-muted hover:text-light-on-surface underline-offset-2 hover:underline">
                    Hapus
                  </button>
                </div>
              ) : (
                <div className="flex gap-gutter-sm">
                  <Input
                    id={ids.promo}
                    value={promoInput}
                    placeholder="KILAT10 atau kode affiliate"
                    autoCapitalize="characters"
                    maxLength={40}
                    onChange={(e) => {
                      setPromoInput(e.target.value.toUpperCase());
                      setPromoStatus(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void applyPromo();
                      }
                    }}
                    className="uppercase placeholder:normal-case"
                  />
                  <Button variant="dark" onClick={applyPromo} loading={promoLoading} disabled={!promoInput.trim() || !pkg.promoEligible}>
                    Pakai
                  </Button>
                </div>
              )}
            </Field>
            {(() => {
              const msg = promoStatus ?? activePromo;
              if (!msg) return null;
              return (
                <p role="status" className={cn("-mt-1 inline-flex items-center gap-1 font-body text-body-sm", msg.valid ? "text-emerald-deep" : "text-light-error")}>
                  <Icon name={msg.valid ? "check_circle" : "error"} className="text-[15px]" />
                  {msg.message}
                </p>
              );
            })()}
            </>
          ) : (
            <button type="button" onClick={() => setPromoOpen(true)} className="self-start inline-flex items-center gap-1 font-label text-label-md text-light-muted hover:text-light-on-surface underline-offset-2 hover:underline">
              <Icon name="local_offer" className="text-body-md" />
              Punya kode promo / referral?
            </button>
          )}
        </fieldset>

        <dl className="pt-gutter-md border-t border-light-outline flex flex-col gap-1.5">
          <div className="flex items-center justify-between font-body text-body-md text-light-muted">
            <dt>{pkg.name}</dt>
            <dd className="tabular-nums">{formatRupiah(pricing.gross)}</dd>
          </div>
          {pricing.discount > 0 ? (
            <div className="flex items-center justify-between font-body text-body-md text-emerald-deep">
              <dt>Diskon {pricing.discountPct}%{activePromo?.code ? ` (${activePromo.code})` : ""}</dt>
              <dd className="tabular-nums">−{formatRupiah(pricing.discount)}</dd>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-gutter-md pt-1">
            <dt className="font-body text-body-md text-light-on-surface">Total Pembayaran</dt>
            <dd className="font-headline text-headline-md text-light-on-surface tabular-nums">{formatRupiah(pricing.net)}</dd>
          </div>
          <p className="font-body text-body-sm text-light-muted text-right">
            Dapat <b className="font-label text-light-on-surface">{pkg.creditsLabel}</b>
            {pkg.billingType === "annual" ? " selama 12 bulan" : null}
          </p>
        </dl>
      </div>

      {/* Right: QRIS panel */}
      <div className="md:col-span-6 bg-light-surface-card border border-light-outline rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-xs">
            <span className="px-2.5 py-1 rounded bg-light-secondary text-light-on-secondary font-headline text-label-sm tracking-wider">QRIS</span>
          </div>
          {step === "qris" ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface border font-label text-label-sm tabular-nums",
                remainingMs < 60_000 ? "border-red-200 text-light-error" : "border-light-outline text-light-on-surface",
              )}
              aria-label={`Sisa waktu ${mm} menit ${ss} detik`}
            >
              <Icon name="schedule" className="text-body-sm" />
              {mm}:{ss}
            </span>
          ) : null}
        </div>

        {step === "form" ? (
          <>
            <div className="hidden md:flex relative bg-light-surface border border-light-outline rounded-lg p-gutter-lg flex-col items-center gap-gutter-sm">
              <div className="relative w-44 h-44 p-2 rounded-md bg-light-surface border border-light-outline">
                <QrPlaceholder className="w-full h-full text-light-outline-strong" />
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface/95 border border-light-outline font-label text-label-sm text-light-muted shadow-sm">
                    <Icon name="lock" className="text-body-md" />
                    QR muncul setelah klik Bayar
                  </span>
                </span>
              </div>
              <span className="font-body text-body-sm text-light-muted text-center">GoPay • OVO • DANA • ShopeePay • BCA • Mandiri</span>
            </div>
            {payError ? (
              <p role="alert" className="inline-flex items-start gap-1 font-body text-body-sm text-light-error">
                <Icon name="error" className="text-[15px] mt-0.5" />
                {payError}
              </p>
            ) : null}
            <Button size="lg" icon="qr_code_2" onClick={pay} loading={paying} className="w-full mt-auto">
              Bayar {formatRupiah(pricing.net)} dengan QRIS
            </Button>
            <p className="font-body text-body-sm text-light-muted text-center">Render gagal? Kredit kembali otomatis.</p>
          </>
        ) : null}

        {step === "qris" && order ? (
          <>
            {/* compact summary for mobile (left column hidden) */}
            <div className="md:hidden flex items-center justify-between gap-gutter-sm rounded-md bg-light-surface border border-light-outline px-gutter-md py-2">
              <span className="font-label text-label-md text-light-on-surface truncate">{pkg.name}</span>
              <span className="font-headline text-title-md tabular-nums">{formatRupiah(order.pricing.net)}</span>
            </div>
            <div className="bg-light-surface border border-light-outline rounded-lg p-gutter-lg flex flex-col items-center gap-gutter-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={order.qrImage} alt={`Kode QRIS pembayaran ${formatRupiah(order.pricing.net)}`} className="w-52 h-52 rounded-md border border-light-outline bg-white p-1.5 [image-rendering:pixelated]" />
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">{formatRupiah(order.pricing.net)}</span>
              <span className="font-label text-label-sm text-light-muted text-center break-all">Order ID: {order.orderId}</span>
              <span className="font-body text-body-sm text-light-muted text-center">GoPay • OVO • DANA • ShopeePay • BCA • Mandiri</span>
            </div>
            <p className="inline-flex items-center justify-center gap-gutter-xs font-body text-body-sm text-light-muted" aria-live="polite">
              <Spinner className="text-light-muted" />
              Menunggu pembayaran…
            </p>
            {isMock ? (
              <Button variant="dark" icon="science" onClick={simulatePay} loading={mockPaying} className="w-full">
                Simulasi Bayar QRIS (Mode Mock)
              </Button>
            ) : null}
            <Button variant={isMock ? "outline" : "primary"} size="lg" icon="check_circle" onClick={manualCheck} loading={checking} className="w-full">
              Saya Sudah Bayar
            </Button>
            {payError ? <p role="alert" className="font-body text-body-sm text-light-error text-center">{payError}</p> : null}
            <div className="flex items-center justify-between gap-gutter-sm">
              <a href={order.qrImage} download={`qris-${order.orderId}.png`} className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-light-on-surface hover:text-light-muted transition-colors duration-state-change">
                <Icon name="download" className="text-body-md" />
                Simpan Gambar QRIS
              </a>
              <button type="button" onClick={onClose} className="font-label text-label-sm text-light-muted hover:text-light-on-surface transition-colors duration-state-change">
                Batal &amp; Kembali
              </button>
            </div>
          </>
        ) : null}

        {step === "success" ? (
          <div className="flex flex-col items-center text-center gap-gutter-md py-gutter-lg animate-pop-in" role="status">
            <span className="w-16 h-16 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center">
              <Icon name="verified" fill className="text-[34px]" />
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="font-headline text-headline-md text-light-on-surface">Pembayaran berhasil!</h3>
              <p className="font-body text-body-md text-light-muted">
                <b className="font-label text-light-on-surface">+{paid?.creditsAdded ?? pkg.credits} kredit</b> masuk ke akunmu
                {paid?.user ? ` • saldo sekarang ${paid.user.credits} kredit` : ""}.
              </p>
            </div>
            <Button size="lg" iconRight="arrow_forward" onClick={finish} className="w-full">
              {onPaid ? "Lanjutkan" : "Tutup"}
            </Button>
            {onPaid ? <p className="font-body text-body-sm text-light-muted">Melanjutkan otomatis…</p> : null}
          </div>
        ) : null}

        {step === "expired" ? (
          <div className="flex flex-col items-center text-center gap-gutter-md py-gutter-lg" role="alert">
            <span className="w-14 h-14 rounded-full bg-amber-50 border border-amber-200 text-amber-700 inline-flex items-center justify-center">
              <Icon name="timer_off" className="text-[28px]" />
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="font-headline text-title-lg text-light-on-surface">QRIS sudah kedaluwarsa</h3>
              <p className="font-body text-body-md text-light-muted">Belum ada pembayaran dalam 15 menit. Saldo tidak terpotong.</p>
            </div>
            <Button size="lg" icon="refresh" onClick={newQr} loading={paying} className="w-full">
              Buat QR Baru
            </Button>
            <button type="button" onClick={() => setStep("form")} className="font-label text-label-sm text-light-muted hover:text-light-on-surface">
              Ganti paket
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Stitch's vector QR pattern, used as a placeholder before the real QR exists. */
function QrPlaceholder({ className }: { className?: string }) {
  const mods: Array<[number, number, number, number]> = [
    [44, 6, 8, 8], [56, 6, 8, 8], [68, 14, 8, 8], [44, 22, 16, 8], [68, 26, 8, 8], [6, 44, 8, 16], [18, 48, 8, 8], [30, 44, 8, 8],
    [6, 68, 16, 8], [26, 64, 12, 12], [84, 44, 12, 8], [104, 44, 12, 12], [88, 60, 8, 16], [104, 64, 12, 8], [44, 84, 12, 8],
    [64, 84, 12, 12], [44, 100, 8, 16], [60, 104, 16, 12], [84, 84, 12, 12], [104, 84, 12, 8], [92, 104, 24, 12],
  ];
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      {[
        [4, 4],
        [84, 4],
        [4, 84],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width="32" height="32" rx="4" fill="none" stroke="currentColor" strokeWidth="6" />
          <rect x={x + 9} y={y + 9} width="14" height="14" rx="2" fill="currentColor" />
        </g>
      ))}
      {mods.map(([x, y, w, h]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} fill="currentColor" />
      ))}
      <rect x="44" y="44" width="32" height="32" rx="8" fill="#9EFF00" />
      <path d="M62 50L53 62H60L58 70L67 58H60L62 50Z" fill="#0F172A" />
    </svg>
  );
}
