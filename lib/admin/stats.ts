/**
 * Owner dashboard numbers ("Ringkasan"). Days are counted in WIB (UTC+7).
 * AI cost is an estimate from config/pricing.json (`estCostIdr` per action, failed attempts included).
 */
import "server-only";
import { getDb } from "@/lib/db";
import { FIRST_ORDER, PRICING, getPackage } from "@/lib/pricing";

const WIB_MS = 7 * 3600_000;
const DAY_MS = 86_400_000;

/** Start of the WIB day `daysAgo` days before today, as epoch ms. */
function wibDayStart(now: number, daysAgo = 0) {
  const local = now + WIB_MS;
  return local - (local % DAY_MS) - WIB_MS - daysAgo * DAY_MS;
}

function wibDayKey(ts: number) {
  return new Date(ts + WIB_MS).toISOString().slice(0, 10);
}

type Num = number | null;

export function getOverview(days: number) {
  const sql = getDb().$client;
  const now = Date.now();
  const since = wibDayStart(now, days - 1);
  const today = wibDayStart(now);
  const one = <T>(q: string, ...p: unknown[]) => sql.prepare(q).get(...p) as T;
  const all = <T>(q: string, ...p: unknown[]) => sql.prepare(q).all(...p) as T[];

  // --- Revenue -------------------------------------------------------------
  const rev = one<{ orders: number; gross: Num; discount: Num; net: Num; buyers: number }>(
    `SELECT count(*) orders, sum(gross_amount) gross, sum(discount_amount) discount, sum(net_amount) net, count(DISTINCT user_id) buyers
     FROM transactions WHERE status = 'settlement' AND settled_at >= ?`,
    since,
  );
  const revToday = one<{ net: Num; orders: number }>(
    `SELECT sum(net_amount) net, count(*) orders FROM transactions WHERE status = 'settlement' AND settled_at >= ?`,
    today,
  );
  const net = rev.net ?? 0;
  const commission =
    one<{ s: Num }>(
      `SELECT sum(c.commission_amount) s FROM commissions c JOIN transactions t ON t.id = c.transaction_id WHERE t.settled_at >= ?`,
      since,
    ).s ?? 0;
  const paymentFee = Math.round((net * PRICING.paymentFeePct) / 100);

  // --- AI cost (estimate) ----------------------------------------------------
  const jobRows = all<{ job_type: string; action_code: string | null; status: string; n: number }>(
    `SELECT job_type, action_code, status, count(*) n FROM render_jobs WHERE created_at >= ? GROUP BY job_type, action_code, status`,
    since,
  );
  const actions = PRICING.actions as Record<string, { estCostIdr: number }>;
  let aiCost = 0;
  let previews = 0;
  let rendersDone = 0;
  let rendersFailed = 0;
  for (const r of jobRows) {
    const isPreview = r.job_type === "free_preview";
    if (isPreview) previews += r.n;
    else if (r.status === "completed") rendersDone += r.n;
    else if (r.status === "failed") rendersFailed += r.n;
    if (r.status !== "completed" && r.status !== "failed") continue;
    const cost = isPreview ? PRICING.actions.free_preview.estCostIdr : (actions[r.action_code ?? ""]?.estCostIdr ?? 0);
    aiCost += cost * r.n;
  }

  // --- Funnel & first order -------------------------------------------------
  const paidPreviews = one<{ n: number }>(
    `SELECT count(DISTINCT preview_id) n FROM transactions WHERE status = 'settlement' AND settled_at >= ? AND preview_id IS NOT NULL`,
    since,
  ).n;
  const newBuyers = one<{ n: number }>(
    `SELECT count(*) n FROM (SELECT user_id, min(settled_at) first FROM transactions WHERE status = 'settlement' GROUP BY user_id) WHERE first >= ?`,
    since,
  ).n;
  const firstOrderSold = one<{ n: number }>(
    `SELECT count(*) n FROM transactions WHERE status = 'settlement' AND package_code = ? AND settled_at >= ?`,
    FIRST_ORDER.code,
    since,
  ).n;
  const firstOrderAll = one<{ buyers: number; repeat: number }>(
    `SELECT count(*) buyers,
            sum(CASE WHEN EXISTS (SELECT 1 FROM transactions o WHERE o.user_id = f.user_id AND o.status = 'settlement' AND o.package_code <> ?) THEN 1 ELSE 0 END) repeat
     FROM (SELECT DISTINCT user_id FROM transactions WHERE status = 'settlement' AND package_code = ?) f`,
    FIRST_ORDER.code,
    FIRST_ORDER.code,
  );

  // --- Breakdown, queue, liabilities ---------------------------------------
  const packages = all<{ code: string; orders: number; net: Num }>(
    `SELECT package_code code, count(*) orders, sum(net_amount) net FROM transactions
     WHERE status = 'settlement' AND settled_at >= ? GROUP BY package_code ORDER BY net DESC`,
    since,
  ).map((p) => ({ code: p.code, name: getPackage(p.code)?.name ?? p.code, orders: p.orders, net: p.net ?? 0 }));
  const pending = one<{ n: number }>(`SELECT count(*) n FROM transactions WHERE status = 'pending' AND created_at >= ?`, since).n;
  const expired = one<{ n: number }>(`SELECT count(*) n FROM transactions WHERE status = 'expire' AND created_at >= ?`, since).n;
  const queue = one<{ queued: number; processing: number }>(
    `SELECT sum(status = 'queued') queued, sum(status = 'processing') processing FROM render_jobs`,
  );
  const refunded =
    one<{ s: Num }>(`SELECT sum(amount) s FROM credit_ledger WHERE reason = 'system_refund' AND created_at >= ?`, since).s ?? 0;
  const creditsOutstanding = one<{ s: Num }>(`SELECT sum(credits) s FROM users`).s ?? 0;
  const pendingPayout =
    one<{ s: Num }>(`SELECT sum(commission_amount) s FROM commissions WHERE status IN ('holding', 'available', 'requested')`).s ?? 0;

  // --- Daily series (net revenue) -------------------------------------------
  const byDay = new Map<string, { net: number; orders: number }>();
  for (let i = days - 1; i >= 0; i--) byDay.set(wibDayKey(wibDayStart(now, i)), { net: 0, orders: 0 });
  for (const r of all<{ settled_at: number; net_amount: number }>(
    `SELECT settled_at, net_amount FROM transactions WHERE status = 'settlement' AND settled_at >= ?`,
    since,
  )) {
    const d = byDay.get(wibDayKey(r.settled_at));
    if (d) {
      d.net += r.net_amount;
      d.orders += 1;
    }
  }

  return {
    days,
    since: new Date(since).toISOString(),
    revenue: {
      gross: rev.gross ?? 0,
      discount: rev.discount ?? 0,
      net,
      paymentFee,
      commission,
      aiCost,
      grossProfit: net - paymentFee - commission - aiCost,
      orders: rev.orders,
      buyers: rev.buyers,
      newBuyers,
      todayNet: revToday.net ?? 0,
      todayOrders: revToday.orders,
      pending,
      expired,
    },
    funnel: { previews, paidPreviews, conversionPct: previews ? Math.round((paidPreviews / previews) * 1000) / 10 : 0 },
    firstOrder: { sold: firstOrderSold, buyersAllTime: firstOrderAll.buyers, repeatAllTime: firstOrderAll.repeat ?? 0 },
    renders: { done: rendersDone, failed: rendersFailed, refundedCredits: refunded, queued: queue.queued ?? 0, processing: queue.processing ?? 0 },
    liabilities: { creditsOutstanding, creditsValueIdr: creditsOutstanding * PRICING.creditValueIdr, pendingPayout },
    packages,
    daily: [...byDay.entries()].map(([date, v]) => ({ date, ...v })),
  };
}

export type Overview = ReturnType<typeof getOverview>;
