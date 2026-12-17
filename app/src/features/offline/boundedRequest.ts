/**
 * Runs one request with a signal that cancels it after `timeoutMs`, or with `runSignal` when the
 * run it belongs to is cancelled. Its outcome, or its error, is the request's.
 */
export async function boundedRequest<T>(
  timeoutMs: number,
  request: (signal: AbortSignal) => Promise<T>,
  runSignal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (runSignal?.aborted) {
    abort();
  }
  runSignal?.addEventListener('abort', abort);
  const timer = setTimeout(abort, timeoutMs);
  try {
    return await request(controller.signal);
  } finally {
    clearTimeout(timer);
    runSignal?.removeEventListener('abort', abort);
  }
}
