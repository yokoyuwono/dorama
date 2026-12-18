/** Client-safe shapes of the /api/jobs responses (see docs/ARCHITECTURE.md → Render). */
export type JobStatus = "queued" | "processing" | "completed" | "failed";

export type JobOutputs = {
  videoUrl?: string;
  imageUrl?: string;
  posterUrl?: string;
  srtUrl?: string;
  caption?: string;
  hashtags?: string[];
  durationSec?: number;
};

export type JobDetail = {
  id: string;
  status: JobStatus;
  progressStep: number;
  progressLabel: string | null;
  jobType: string;
  actionCode: string | null;
  actionLabel: string;
  creditsCharged: number;
  refunded: boolean;
  errorMessage: string | null;
  parentId: string | null;
  input: {
    productName: string;
    style: string;
    styleLabel: string;
    hook: string;
    hookIndex: number | null;
    resolution: string | null;
    durationSec: number | null;
    productImageUrl: string | null;
    source: string | null;
  };
  script: { hook_text?: string; voiceover_script?: string; caption?: string; hashtags?: string[] } | null;
  outputs: JobOutputs;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  retryCount: number;
  /** position in the render queue (queued jobs only) */
  queuePosition: number | null;
};

export type JobListItem = Pick<
  JobDetail,
  "id" | "status" | "progressStep" | "progressLabel" | "jobType" | "actionCode" | "actionLabel" | "creditsCharged" | "refunded" | "createdAt" | "completedAt" | "parentId"
> & {
  productName: string;
  thumbnailUrl: string | null;
  durationSec: number | null;
  hasVideo: boolean;
};
