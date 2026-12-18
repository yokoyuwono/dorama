/**
 * Midtrans Core API (QRIS) + webhook signature helpers.
 * MOCK_MODE: no network — a local QRIS payload is generated and payment is simulated by
 * POSTing a correctly-signed notification to our own webhook (/api/mock/midtrans/pay).
 */
import "server-only";
import crypto from "node:crypto";
import QRCode from "qrcode";
import { env, midtransServerKey } from "@/lib/env";

export type MidtransNotification = {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
  transaction_status: string;
  transaction_id?: string;
  payment_type?: string;
  fraud_status?: string;
  transaction_time?: string;
  settlement_time?: string;
  [k: string]: unknown;
};

/** SHA512(order_id + status_code + gross_amount + ServerKey) — PRD §2B.1 */
export function computeSignature(orderId: string, statusCode: string, grossAmount: string, serverKey = midtransServerKey()) {
  return crypto.createHash("sha512").update(orderId + statusCode + grossAmount + serverKey).digest("hex");
}

export function verifySignature(n: Pick<MidtransNotification, "order_id" | "status_code" | "gross_amount" | "signature_key">) {
  const key = midtransServerKey();
  if (!key || !n.signature_key) return false;
  const expected = computeSignature(n.order_id, n.status_code, n.gross_amount, key);
  const a = Buffer.from(expected);
  const b = Buffer.from(String(n.signature_key));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function grossAmountString(amount: number) {
  return `${amount}.00`;
}

export function newOrderId() {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `KA-${ymd}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

export type QrisCharge = { qrString: string; qrUrl: string | null; qrImage: string; expiresAt: Date };

/** Create a QRIS charge. Returns the raw QR string and a PNG data URL ready for <img>. */
export async function createQrisCharge(orderId: string, amount: number, customer: { email?: string | null; phone?: string | null }): Promise<QrisCharge> {
  const expiresAt = new Date(Date.now() + 15 * 60_000);
  if (env.MOCK_MODE || !env.MIDTRANS_SERVER_KEY) {
    // Not a payable QR — a local placeholder that encodes the order for the simulator.
    const qrString = `00020101021226610016ID.CO.KILATADS.MOCK0118${orderId}5204581253033605404${amount}5802ID5913KILATADS AI6007JAKARTA6304MOCK`;
    return { qrString, qrUrl: null, qrImage: await QRCode.toDataURL(qrString, { margin: 1, width: 320 }), expiresAt };
  }

  const base = env.MIDTRANS_IS_PRODUCTION ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com";
  const res = await fetch(`${base}/v2/charge`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: "Basic " + Buffer.from(env.MIDTRANS_SERVER_KEY + ":").toString("base64"),
    },
    body: JSON.stringify({
      payment_type: "qris",
      transaction_details: { order_id: orderId, gross_amount: amount },
      customer_details: { email: customer.email ?? undefined, phone: customer.phone ?? undefined },
      qris: { acquirer: "gopay" },
      custom_expiry: { expiry_duration: 15, unit: "minute" },
    }),
  });
  const data = (await res.json()) as { status_code?: string; status_message?: string; qr_string?: string; actions?: Array<{ name: string; url: string }> };
  if (!res.ok || !data.qr_string) throw new Error(`Midtrans charge failed: ${data.status_message ?? res.status}`);
  const qrUrl = data.actions?.find((a) => a.name === "generate-qr-code")?.url ?? null;
  return { qrString: data.qr_string, qrUrl, qrImage: await QRCode.toDataURL(data.qr_string, { margin: 1, width: 320 }), expiresAt };
}

/** Build a signed settlement notification exactly like Midtrans would send it (mock only). */
export function buildMockNotification(orderId: string, grossAmount: number, status: "settlement" | "expire" = "settlement"): MidtransNotification {
  const status_code = status === "settlement" ? "200" : "407";
  const gross_amount = grossAmountString(grossAmount);
  return {
    order_id: orderId,
    status_code,
    gross_amount,
    transaction_status: status,
    transaction_id: crypto.randomUUID(),
    payment_type: "qris",
    fraud_status: "accept",
    transaction_time: new Date().toISOString().replace("T", " ").slice(0, 19),
    settlement_time: new Date().toISOString().replace("T", " ").slice(0, 19),
    signature_key: computeSignature(orderId, status_code, gross_amount),
  };
}
