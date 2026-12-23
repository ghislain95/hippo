import { useMemo } from 'react';

import type { CacheDb } from '@/features/offline/db/CacheDb';
import {
  dropPassedCard,
  forgetPassedCards,
  keepPassedCard,
  takeUpPassedCards,
  type AnsweredCards,
  type PassedCard,
} from '@/features/offline/passedCards';
import { useOfflineDatabase } from '@/features/offline/useSyncState';

export type { PassedCard } from '@/features/offline/passedCards';

/**
 * The cards passed of a review left before « Terminer » (RG-148, review-deck design D4), written to
 * the copy one after the other, in the order asked. The screen never waits for a write: a copy that
 * is unavailable or cannot write costs cards seen twice, never an item, so nothing here rejects and
 * nothing is said. The same functions at each render.
 */
export function usePassedCards() {
  const database = useOfflineDatabase();
  return useMemo(() => {
    const onCopy = async <T>(work: (db: CacheDb) => Promise<T>): Promise<T | null> => {
      try {
        const db = await database();
        return db === null ? null : await work(db);
      } catch {
        return null;
      }
    };
    return {
      /** Those of the review answered, once every write asked before is made; none without a copy. */
      takeUp: async (review: AnsweredCards): Promise<readonly PassedCard[]> =>
        (await onCopy((db) => takeUpPassedCards(db, review))) ?? [],
      keep: (card: PassedCard, lastReviewAt: string | null): void => {
        void onCopy((db) => keepPassedCard(db, card, lastReviewAt));
      },
      drop: (key: string): void => {
        void onCopy((db) => dropPassedCard(db, key));
      },
      forget: (): void => {
        void onCopy(forgetPassedCards);
      },
    };
  }, [database]);
}
