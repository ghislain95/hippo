// The cards passed of a review left before « Terminer », in the copy (RG-148, review-deck design D4):
// the table `passed_cards`, one row a card. Known to this iPhone alone, never sent; lost with the
// copy, a review starts at its first card. Identifiers and dates, no content; but the key of a type
// is made from its name, one more reason for a file out of the backups (RG-92). No log in this module.
import type { CacheDb } from '@/features/offline/db/CacheDb';

export type PassedCard = {
  /** « category:7 », « type:video_guide » or « item:01J… ». */
  key: string;
  /** The analysis the card of an item showed, in milliseconds; null for a proposal. */
  analyzedMs: number | null;
};

/** A review as the server answered it: the last one completed, null before the first, and its cards. */
export type AnsweredCards = { lastReviewAt: string | null; keys: readonly string[] };

/**
 * The cards passed since that last review, in the order they were passed. Those of another review,
 * and those this one no longer has, are forgotten. In a write, so that every card passed before is
 * there, even when the copy was busy.
 */
export function takeUpPassedCards(
  db: CacheDb,
  { lastReviewAt, keys }: AnsweredCards,
): Promise<PassedCard[]> {
  return db.write(async (tx) => {
    await tx.run(
      `DELETE FROM passed_cards
       WHERE last_review_at IS NOT ? OR key NOT IN (SELECT value FROM json_each(?))`,
      [lastReviewAt, JSON.stringify(keys)],
    );
    return tx.all<PassedCard>(
      'SELECT key, analyzed_ms AS analyzedMs FROM passed_cards ORDER BY position',
    );
  });
}

/** Keeps a card passed, after the others; passed already, it goes last with what it showed now. */
export function keepPassedCard(
  db: CacheDb,
  { key, analyzedMs }: PassedCard,
  lastReviewAt: string | null,
): Promise<void> {
  return db.write((tx) =>
    tx.run(
      'INSERT OR REPLACE INTO passed_cards (key, analyzed_ms, last_review_at) VALUES (?, ?, ?)',
      [key, analyzedMs, lastReviewAt],
    ),
  );
}

/** Drops a card that came back (« Précédente »). */
export function dropPassedCard(db: CacheDb, key: string): Promise<void> {
  return db.write((tx) => tx.run('DELETE FROM passed_cards WHERE key = ?', [key]));
}

/** Forgets them all: the review is completed. */
export function forgetPassedCards(db: CacheDb): Promise<void> {
  return db.write((tx) => tx.run('DELETE FROM passed_cards'));
}
