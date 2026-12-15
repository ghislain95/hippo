/** One request of the replay waits this long at most, then it is cancelled. */
export const WRITE_TIMEOUT_MS = 15_000;

/**
 * An image's upload waits this long at most, as the share extension: the 5 minutes the server
 * gives an upload, and a margin (app-capture design D3).
 */
export const IMAGE_TIMEOUT_MS = 330_000;

/** The 4xx statuses that stop the replay, every row kept, rather than refuse what was sent. */
export const RETRIED_LATER: ReadonlySet<number> = new Set([401, 408, 429]);
