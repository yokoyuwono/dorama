/**
 * SQLite connection (better-sqlite3 + Drizzle), created once per process.
 * Migrations in ./drizzle run automatically on first use; in MOCK_MODE demo data is seeded.
 * Server-only: never import this from a client component.
 */
import "server-only";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";
import { env } from "@/lib/env";
import { seedIfEmpty } from "./seed";

export type DB = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

const g = globalThis as unknown as { __kilatDb?: DB };

function create(): DB {
  const file = path.resolve(/*turbopackIgnore: true*/ process.cwd(), env.DATABASE_PATH);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite, { schema }) as DB;
  migrate(db, { migrationsFolder: path.resolve(/*turbopackIgnore: true*/ process.cwd(), "drizzle") });
  if (env.MOCK_MODE) seedIfEmpty(db);
  return db;
}

export function getDb(): DB {
  if (!g.__kilatDb) g.__kilatDb = create();
  return g.__kilatDb;
}

export { schema };
