/**
 * Supabase client placeholder. Locally the app runs on SQLite (lib/db); the production
 * schema lives in supabase/migrations/001_init.sql. Swap lib/db queries for Supabase when
 * NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are set and MOCK_MODE=false.
 */
import { env } from "@/lib/env";

export const supabaseConfigured = Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
