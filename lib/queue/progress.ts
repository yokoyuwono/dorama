import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

/**
 * UI pipeline stages (progress bar on /project/[id]). Worker steps map onto these:
 *  step1 script → 0, step2 image → 1, step3 video → 2, step4 audio+srt & step5 ffmpeg → 3, done → 4
 */
export const PROGRESS_STAGES = ["Skrip AI", "Foto Komposisi", "Render Video", "Audio & Subtitle"] as const;

export function setProgress(jobId: string, step: number, label?: string) {
  getDb()
    .update(schema.renderJobs)
    .set({ progressStep: step, progressLabel: label ?? PROGRESS_STAGES[Math.min(step, PROGRESS_STAGES.length - 1)] })
    .where(eq(schema.renderJobs.id, jobId))
    .run();
}

export function saveJobFields(jobId: string, fields: Partial<typeof schema.renderJobs.$inferInsert>) {
  getDb().update(schema.renderJobs).set(fields).where(eq(schema.renderJobs.id, jobId)).run();
}
