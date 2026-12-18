/**
 * Polling worker for QUEUE_DRIVER=db. Started in-process by instrumentation.ts
 * (WORKER_INPROCESS=true) or standalone via `npm run worker`.
 * Claims jobs with a single atomic UPDATE ... RETURNING so two workers never take the same row.
 */
import "server-only";
import { getDb } from "@/lib/db";
import { env } from "@/lib/env";
import { releaseMaturedCommissions } from "@/lib/affiliate";
import { rollSubscriptionPeriods } from "@/lib/payments";
import { runJobById } from "./runner";

const STALE_LOCK_MS = 10 * 60_000;
const g = globalThis as unknown as { __kilatDbWorker?: { active: number; timer: NodeJS.Timeout } };

function claimNext(): string | null {
  const now = Date.now();
  const row = getDb()
    .$client.prepare(
      `UPDATE render_jobs SET status = 'processing', locked_at = ?, started_at = coalesce(started_at, ?)
       WHERE id = (SELECT id FROM render_jobs WHERE status = 'queued' AND (run_after IS NULL OR run_after <= ?)
                   ORDER BY created_at LIMIT 1)
       RETURNING id`,
    )
    .get(now, now, now) as { id: string } | undefined;
  return row?.id ?? null;
}

function recoverStale() {
  // Jobs left 'processing' by a crashed/restarted process go back to the queue.
  getDb()
    .$client.prepare(`UPDATE render_jobs SET status = 'queued', locked_at = NULL WHERE status = 'processing' AND (locked_at IS NULL OR locked_at < ?)`)
    .run(Date.now() - STALE_LOCK_MS);
}

let lastHousekeeping = 0;
function housekeeping() {
  if (Date.now() - lastHousekeeping < 60_000) return;
  lastHousekeeping = Date.now();
  try {
    releaseMaturedCommissions();
    rollSubscriptionPeriods();
    getDb()
      .$client.prepare(`UPDATE transactions SET status = 'expire' WHERE status = 'pending' AND expires_at IS NOT NULL AND expires_at < ?`)
      .run(Date.now());
  } catch (e) {
    console.error("[worker] housekeeping failed", e);
  }
}

export function startDbWorker() {
  if (g.__kilatDbWorker) return;
  const state = { active: 0, timer: undefined as unknown as NodeJS.Timeout };
  g.__kilatDbWorker = state;
  // On a fresh process nothing can legitimately be running yet.
  getDb().$client.prepare(`UPDATE render_jobs SET status = 'queued', locked_at = NULL WHERE status = 'processing'`).run();
  const tick = () => {
    try {
      recoverStale();
      housekeeping();
      while (state.active < env.WORKER_CONCURRENCY) {
        const id = claimNext();
        if (!id) break;
        state.active++;
        runJobById(id)
          .catch((e) => console.error("[worker] unexpected", e))
          .finally(() => state.active--);
      }
    } catch (e) {
      console.error("[worker] tick failed", e);
    }
  };
  state.timer = setInterval(tick, 1000);
  state.timer.unref?.();
  console.log(`[worker] db queue worker started (concurrency ${env.WORKER_CONCURRENCY})`);
}
