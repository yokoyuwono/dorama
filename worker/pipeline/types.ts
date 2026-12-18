import "server-only";
import type { RenderJob } from "@/lib/db/schema";
import type { RenderInput } from "@/lib/render-jobs";

/** Shared state passed through the pipeline steps of one attempt. */
export type PipelineCtx = {
  job: RenderJob;
  input: RenderInput;
  /** absolute path of a file inside this attempt's private temp dir */
  tmp: (name: string) => string;
  /** intermediate results persisted in render_jobs.output_urls so a retry can reuse paid steps */
  intermediate: Record<string, unknown>;
  persistIntermediate: (patch: Record<string, unknown>) => void;
};
