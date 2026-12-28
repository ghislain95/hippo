import { useReviewRead } from '../useReview';

/**
 * Reads the review while the sea rises and covers (rising-sea design D4), and draws nothing: the review
 * that opens finds this read. Gone without it, the read is aborted.
 */
export function ReadAhead() {
  useReviewRead();
  return null;
}
