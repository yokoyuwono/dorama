/**
 * File storage. Local driver writes under public/uploads (temp inputs) and
 * public/outputs (finished assets) and returns URLs served by app/media/[...path]
 * (/media/uploads/..., /media/outputs/...) — `next start` does not serve files added to
 * public/ after the build. Treat returned URLs as opaque.
 * The R2 driver (lib/r2.ts) keeps the same API: temp/ ↔ uploads, outputs/ ↔ outputs.
 */
import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { env } from "@/lib/env";
import * as r2 from "@/lib/r2";

export type Bucket = "uploads" | "outputs";

const PUBLIC_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "public");

export function localPathFor(bucket: Bucket, key: string) {
  return path.join(PUBLIC_DIR, bucket, key);
}

/** Absolute filesystem path for a URL previously returned by saveFile (local driver only). */
export function urlToLocalPath(url: string) {
  let clean = url.split("?")[0];
  if (clean.startsWith("/media/")) clean = clean.slice("/media".length);
  if (!clean.startsWith("/uploads/") && !clean.startsWith("/outputs/")) throw new Error(`Not a local storage URL: ${url}`);
  const p = path.join(PUBLIC_DIR, clean);
  if (!p.startsWith(PUBLIC_DIR)) throw new Error("Path traversal");
  return p;
}

export function randomKey(ext: string, prefix = "") {
  const d = new Date().toISOString().slice(0, 10);
  return `${prefix ? prefix + "/" : ""}${d}/${crypto.randomUUID()}.${ext.replace(/^\./, "")}`;
}

/** Save bytes and return a URL the browser can load. */
export async function saveFile(bucket: Bucket, key: string, data: Buffer | Uint8Array, contentType: string): Promise<string> {
  if (env.STORAGE_DRIVER === "r2") return r2.putObject(bucket === "uploads" ? `temp/${key}` : `outputs/${key}`, data, contentType);
  const p = localPathFor(bucket, key);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, data);
  return `/media/${bucket}/${key}`;
}

/** Read bytes back from a URL returned by saveFile. */
export async function readFile(url: string): Promise<Buffer> {
  if (url.startsWith("http")) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Fetch ${url} failed: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
  return fs.readFile(urlToLocalPath(url));
}

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png"];
