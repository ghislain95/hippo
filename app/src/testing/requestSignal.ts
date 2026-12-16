// The signal of a request received by a fake server. Imported by tests only.

/** Every request received in a test file: each file has its own module registry, hence its list. */
const kept: Request[] = [];

/**
 * The signal of `request`, which is kept until the test file ends. Node's `Request` holds the only
 * strong reference to the controller that follows the caller's signal: once a fake server forgets
 * the request, the garbage collector may take both, and a later abort never arrives (seen on the CI
 * on 2026-12-16, « A statistics request without answer is cancelled »).
 */
export function requestSignal(request: Request): AbortSignal {
  kept.push(request);
  return request.signal;
}
