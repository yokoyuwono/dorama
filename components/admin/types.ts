/** Shared admin autopilot types (client + server safe). */
export const AUTOPILOT_MAX_ITEMS = 5;
export const AUTOPILOT_ACTIONS = ["image_ad", "video_hemat_5", "video_hemat_10", "video_pro_10"] as const;
export type AutopilotAction = (typeof AUTOPILOT_ACTIONS)[number];

export type AutopilotJob = {
  id: string;
  status: "queued" | "processing" | "completed" | "failed";
  progressStep: number;
  progressLabel: string | null;
  actionCode: string;
  productName: string;
  style: string;
  productImageUrl: string | null;
  outputs: { videoUrl: string | null; imageUrl: string | null; posterUrl: string | null };
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
};

export type AutopilotBatch = { batchId: string; createdAt: string; jobs: AutopilotJob[]; estCostIdr: number };
export type AutopilotResponse = { batches: AutopilotBatch[] };
