/**
 * Terminal render test — runs the full worker pipeline on one product photo, no browser needed.
 *
 *   npm run render:test -- [./photo.jpg] [--action video_hemat_5|video_hemat_10|video_pro_10|image_ad]
 *                          [--name "…"] [--benefits "…"] [--audience "…"] [--style racun_shopee]
 *                          [--hook "…"] [--fail] [--user demo@kilatads.local]
 *
 * Works with MOCK_MODE=true and no API keys (set MOCK_DELAY_FACTOR=0 for instant mock latency).
 * --fail  simulates fal.ai timeout → 1x auto-retry → permanent failure (MOCK_MODE only)
 * --user  charges that user's credits like the web app does, so --fail shows the auto-refund.
 */
import path from "node:path";
import fs from "node:fs";

// The CLI drives the job itself: never start the in-process DB queue poller here.
process.env.WORKER_INPROCESS = "false";

type Args = { photo?: string; flags: Record<string, string | boolean> };

function parseArgs(argv: string[]): Args {
  const flags: Record<string, string | boolean> = {};
  let photo: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, inline] = a.slice(2).split("=", 2);
      if (inline !== undefined) flags[k] = inline;
      else if (argv[i + 1] && !argv[i + 1].startsWith("--")) flags[k] = argv[++i];
      else flags[k] = true;
    } else if (!photo) photo = a;
  }
  return { photo, flags };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { photo, flags } = parseArgs(process.argv.slice(2));
  if (flags.help || flags.h) {
    console.log(fs.readFileSync(__filename, "utf8").split("*/")[0]);
    return;
  }

  const { env } = await import("@/lib/env");
  const { getDb, schema } = await import("@/lib/db");
  const { eq } = await import("drizzle-orm");
  const { saveFile, randomKey, urlToLocalPath } = await import("@/lib/storage");
  const { createRenderJob } = await import("@/lib/render-jobs");
  const { runJobById } = await import("@/lib/queue/runner");
  const { getAction } = await import("@/lib/pricing");
  const { probeDuration } = await import("@/lib/media/ffmpeg");

  const photoPath = path.resolve(photo ?? path.join("public", "samples", "sample-product.jpg"));
  if (!fs.existsSync(photoPath)) throw new Error(`Foto tidak ditemukan: ${photoPath}`);
  const ext = path.extname(photoPath).toLowerCase() === ".png" ? "png" : "jpg";

  const actionCode = String(flags.action ?? "video_hemat_10");
  const action = getAction(actionCode);
  if (!action || action.jobType === "free_preview") throw new Error(`Action tidak valid: ${actionCode}`);
  if (flags.fail && !env.MOCK_MODE) console.warn("⚠  --fail hanya berlaku saat MOCK_MODE=true — diabaikan.");

  const db = getDb();
  let userId: string | null = null;
  if (typeof flags.user === "string") {
    const u = db.select().from(schema.users).where(eq(schema.users.email, flags.user.toLowerCase())).get();
    if (!u) throw new Error(`User ${flags.user} tidak ditemukan`);
    userId = u.id;
    console.log(`👤 User ${u.email} — saldo awal ${u.credits} kredit`);
  }

  const productImageUrl = await saveFile("uploads", randomKey(ext, "products"), fs.readFileSync(photoPath), ext === "png" ? "image/png" : "image/jpeg");
  const created = await createRenderJob({
    userId,
    chargeCredits: Boolean(userId),
    input: {
      source: "cli",
      actionCode: action.code,
      productName: String(flags.name ?? "Glow Serum Vitamin C 30ml"),
      benefits: String(flags.benefits ?? "wajah kusam jadi lebih cerah dalam 7 hari, tekstur ringan, aman BPOM"),
      audience: String(flags.audience ?? "cewek kantoran 20-35 tahun"),
      style: String(flags.style ?? "racun_shopee"),
      hook: typeof flags.hook === "string" ? flags.hook : "",
      productImageUrl,
      simulateFailure: Boolean(flags.fail) && env.MOCK_MODE,
    },
  });
  if (!created.ok) throw new Error(created.error === "insufficient_credits" ? `Kredit tidak cukup (butuh ${created.required}, saldo ${created.balance})` : created.error);
  const jobId = created.jobId;
  console.log(`🎬 Job ${jobId} • ${action.label} • MOCK_MODE=${env.MOCK_MODE}${created.creditsCharged ? ` • -${created.creditsCharged} kredit (saldo ${created.balance})` : ""}`);

  const getJob = () => db.select().from(schema.renderJobs).where(eq(schema.renderJobs.id, jobId)).get()!;
  const started = Date.now();
  let last = "";
  const ticker = setInterval(() => {
    const j = getJob();
    const line = `${j.status} • tahap ${Math.min(j.progressStep + 1, 4)}/4 • ${j.progressLabel ?? ""}${j.retryCount ? ` • retry ${j.retryCount}` : ""}`;
    if (line !== last) {
      last = line;
      console.log(`  [${((Date.now() - started) / 1000).toFixed(1)}s] ${line}`);
    }
  }, 150);

  try {
    for (;;) {
      const j = getJob();
      if (j.status === "completed" || j.status === "failed") break;
      if (j.status === "queued" && j.runAfter && j.runAfter.getTime() > Date.now()) {
        console.log(`  ↻ ${j.errorMessage ?? "retry"} — mencoba lagi dalam ${Math.ceil((j.runAfter.getTime() - Date.now()) / 1000)} dtk`);
        await sleep(j.runAfter.getTime() - Date.now());
      }
      await runJobById(jobId);
    }
  } finally {
    clearInterval(ticker);
  }

  const job = getJob();
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  if (job.status === "failed") {
    console.log(`\n❌ GAGAL setelah ${job.retryCount} retry (${secs}s): ${job.errorMessage}`);
    console.log(`   Refund: ${job.refundedAt ? `${job.creditsCharged} kredit dikembalikan otomatis (system_refund)` : "tidak ada"}`);
    if (userId) {
      const u = db.select().from(schema.users).where(eq(schema.users.id, userId)).get()!;
      console.log(`   Saldo akhir ${u.credits} kredit`);
    }
    process.exitCode = 1;
    return;
  }

  const out = (job.outputUrls ?? {}) as Record<string, unknown>;
  console.log(`\n✅ SELESAI dalam ${secs}s`);
  const show = async (label: string, url: unknown, probe = false) => {
    if (typeof url !== "string") return;
    let p = url;
    try {
      p = urlToLocalPath(url);
    } catch {
      /* remote URL (R2) */
    }
    const dur = probe && p.startsWith("/") ? ` (${(await probeDuration(p)).toFixed(2)} dtk)` : "";
    console.log(`   ${label.padEnd(8)} ${p}${dur}`);
  };
  await show("MP4", out.videoUrl, true);
  await show("Gambar", action.code === "image_ad" ? out.imageUrl : undefined);
  await show("Poster", out.posterUrl);
  await show("SRT", out.srtUrl);
  if (out.voiceProvider) console.log(`   Suara    ${out.voiceProvider}`);
  console.log(`   Caption  ${out.caption}\n   Hashtag  ${(out.hashtags as string[] | undefined)?.join(" ")}`);
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((e) => {
    console.error("render-cli:", e instanceof Error ? e.message : e);
    process.exit(1);
  });
