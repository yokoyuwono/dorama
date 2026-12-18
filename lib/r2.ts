/**
 * Cloudflare R2 (S3-compatible) driver — prepared for production, unused while
 * STORAGE_DRIVER=local. Lifecycle rules (PRD §2B.3) are configured in the R2 dashboard:
 * delete temp/ after 24h and outputs/ after 7 days.
 */
import "server-only";
import { env } from "@/lib/env";

export async function putObject(key: string, _data: Buffer | Uint8Array, _contentType: string): Promise<string> {
  if (!env.R2_ACCOUNT_ID || !env.R2_ACCESS_KEY_ID) {
    throw new Error("R2 is not configured. Set STORAGE_DRIVER=local or fill the R2_* variables.");
  }
  // TODO(production): `npm i @aws-sdk/client-s3 @aws-sdk/s3-request-presigner`, then
  // PutObjectCommand to https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com and return a signed GET URL.
  throw new Error(`R2 upload not implemented yet for ${key}`);
}
