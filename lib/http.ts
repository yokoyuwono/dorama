import "server-only";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";

export function json<T>(data: T, init?: number | ResponseInit) {
  return NextResponse.json(data, typeof init === "number" ? { status: init } : init);
}

/** Standard error shape for every API route: { error: code, message } */
export function apiError(status: number, error: string, message: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error, message, ...extra }, { status });
}

export function clientIp(req: Request) {
  const h = req.headers;
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return h.get("x-real-ip") || "127.0.0.1";
}

/** Salted SHA-256 of the client IP — we never store raw IPs. */
export function ipHash(req: Request) {
  return crypto.createHash("sha256").update(env.IP_HASH_SALT + "|" + clientIp(req)).digest("hex").slice(0, 32);
}
