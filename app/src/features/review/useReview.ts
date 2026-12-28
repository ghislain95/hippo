import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { apiClient } from '@/api/client';
import type { components } from '@/api/schema.gen';
import { WRITE_TIMEOUT_MS } from '@/features/classification/useClassificationWrites';
import { usePassedCards, type PassedCard } from '@/features/offline/usePassedCards';
import { useRequestSync } from '@/features/offline/useSyncState';

import { deckOf } from './deck';

export type Review = components['schemas']['Review'];

/** What reading the review gave (review design D7). Never an error: each case is shown. */
export type ReviewRead =
  | { kind: 'done'; review: Review }
  /** No network, a gateway error, or no answer within the bound. */
  | { kind: 'noAnswer' }
  | { kind: 'tokenRefused' }
  /** Any other status, or a body that is not a review. */
  | { kind: 'failed'; status: number };

const GATEWAY = new Set([502, 503, 504]);
const NONE: readonly PassedCard[] = [];

/**
 * The longest a review read waits for the cards passed (ms). They are taken up in a write of the copy,
 * after every write asked before: one that never ends must not hold the review back.
 */
const PASSED_TIMEOUT_MS = 2_000;

/** What `taking` gives, or no card once it took too long: at worst, cards seen are seen again. */
function takenInTime(taking: Promise<readonly PassedCard[]>): Promise<readonly PassedCard[]> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(NONE), PASSED_TIMEOUT_MS);
    // It never rejects (`usePassedCards`).
    void taking.then((passed) => {
      clearTimeout(timer);
      resolve(passed);
    });
  });
}

function isReview(body: unknown): body is Review {
  if (typeof body !== 'object' || body === null) {
    return false;
  }
  const review = body as Record<string, unknown>;
  const dateOrNull = (value: unknown) => value === null || typeof value === 'string';
  return (
    Array.isArray(review.items) &&
    Array.isArray(review.proposed_categories) &&
    Array.isArray(review.proposed_content_types) &&
    dateOrNull(review.last_review_at) &&
    // The value sent back by « Terminer » (RG-71): never anything but what the contract types.
    dateOrNull(review.reviewed_until)
  );
}

/** What tells the cards of a review from those of another one. */
const cardsOf = (review: Review) => ({
  lastReviewAt: review.last_review_at,
  keys: deckOf(review).map(({ key }) => key),
});

/** One GET /api/review, bounded like a management write; aborted with TanStack's signal. */
async function readReview(signal: AbortSignal): Promise<ReviewRead> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort);
  const timer = setTimeout(abort, WRITE_TIMEOUT_MS);
  try {
    const { data, response } = await apiClient.GET('/api/review', {
      signal: controller.signal,
    });
    if (response.ok) {
      return isReview(data) ? { kind: 'done', review: data } : { kind: 'failed', status: 200 };
    }
    if (response.status === 401) {
      return { kind: 'tokenRefused' };
    }
    return GATEWAY.has(response.status)
      ? { kind: 'noAnswer' }
      : { kind: 'failed', status: response.status };
  } catch (error) {
    // A success whose body is not JSON is the server's fault; anything else is the network's,
    // or the bound running out.
    return error instanceof SyntaxError ? { kind: 'failed', status: 200 } : { kind: 'noAnswer' };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}

/**
 * The review, read from the server once per opening and never again while the screen stays
 * (review design D7): the `reviewed_until` sent must be the one of the list the user saw (RG-71).
 * Online only, never kept: it lives as long as someone observes it, the sea that opens the review
 * (`ReadAhead`), then the review, which starts no other. Left by both, it is aborted and forgotten.
 */
export function useReviewRead() {
  const { takeUp } = usePassedCards();
  return useQuery({
    queryKey: ['review'],
    queryFn: async ({ signal }) => {
      const read = await readReview(signal);
      return {
        read,
        kept: read.kind === 'done' ? await takenInTime(takeUp(cardsOf(read.review))) : NONE,
      };
    },
    networkMode: 'always',
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/**
 * The review for its screen, with what goes with it (`useReviewRead`). A sync is requested at the
 * opening, so that the copy holds the proposals and items the review names.
 */
export function useReview(): {
  read: ReviewRead | undefined;
  /**
   * The cards already passed, read along with the review: no card shows then changes. None when a
   * busy copy does not give them in time; it keeps them.
   */
  kept: readonly PassedCard[];
  /** When the review shown was read: one per read, the key of what the copy names in it. */
  readAt: number;
  retry: () => void;
} {
  const requestSync = useRequestSync();
  const query = useReviewRead();

  useEffect(() => {
    void requestSync();
  }, [requestSync]);

  const { refetch } = query;
  return {
    read: query.isFetching ? undefined : query.data?.read,
    kept: query.data?.kept ?? NONE,
    readAt: query.dataUpdatedAt,
    retry: () => void refetch(),
  };
}
