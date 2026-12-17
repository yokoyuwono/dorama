/** Throw from a pipeline step for transient failures (network / 5xx / timeout). Retried once. */
export class RetryableError extends Error {
  readonly retryable = true;
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = "RetryableError";
  }
}

export function isRetryable(e: unknown) {
  return Boolean(e && typeof e === "object" && "retryable" in e && (e as { retryable: boolean }).retryable);
}

/** Max automatic retries per job (PRD §2B.4: 1x auto-retry on API network errors). */
export const MAX_AUTO_RETRY = 1;
