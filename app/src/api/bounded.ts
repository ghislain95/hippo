/** Without an answer for this long, a read of the server is given up (library design D10). */
export const READ_TIMEOUT_MS = 10_000;

/**
 * Runs `request` with a signal aborted after `ms`, or as soon as `signal` is (the screen no
 * longer shows it): a read of the server never waits for ever (library design D10).
 */
export async function bounded<T>(
  signal: AbortSignal,
  ms: number,
  request: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  // No longer shown: the timer does not wait for the request to end.
  const abort = () => {
    clearTimeout(timer);
    controller.abort();
  };
  signal.addEventListener('abort', abort);
  try {
    return await request(controller.signal);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}
