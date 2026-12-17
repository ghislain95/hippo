/** The only schemes ever opened (RG-02). */
const OPENABLE = /^https?:\/\//i;

/**
 * Whether a link may be opened outside the app: the one place that says so. A caller that fails to
 * open it keeps nothing of the error, which can hold the address (ADR-0027).
 */
export function isOpenable(url: string): boolean {
  return OPENABLE.test(url);
}
