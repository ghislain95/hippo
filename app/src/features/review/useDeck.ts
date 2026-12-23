import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { ReviewEntry } from '@/features/offline/queries';
import { usePassedCards, type PassedCard } from '@/features/offline/usePassedCards';

import { deckOf, type DeckCard } from './deck';
import { cardToKeep, cardToMatch, startOf, type Start } from './passedCards';
import { onPassed } from './passedEvents';
import type { Review } from './useReview';

type Deck = Start & {
  /** The read it was made from: another one makes another deck. */
  review: Review;
};

export type ShownDeck = {
  cards: readonly DeckCard[];
  /** The place of the card shown, from 0; the last page after them all. */
  front: number;
  /** Shows the next card. Nothing is sent nor queued (RG-148). */
  pass: () => void;
  /** Brings the card before back, no longer passed. */
  back: () => void;
};

/**
 * The cards of the review shown and the one in front (review-deck design D2 to D4): their order is
 * made once per read, when the copy has said what it holds (`entries`), and never moves; the cards
 * passed are the only state, from those the copy kept (`kept`), which follows at each change. Null
 * until then.
 */
export function useDeck(
  review: Review | undefined,
  kept: readonly PassedCard[],
  entries: ReadonlyMap<string, ReviewEntry> | null,
): ShownDeck | null {
  const [deck, setDeck] = useState<Deck | null>(null);
  if (review !== undefined && entries !== null && deck?.review !== review) {
    // Set while drawing, as React advises: no card is shown that would then change.
    setDeck({ ...started(review, kept, entries), review });
  }

  useKeptPassed(deck);

  /** Passes the card in front, the one of this item only when given. */
  const passFront = useCallback(
    (itemId?: string) =>
      setDeck((current) => {
        const card = current?.cards[current.passed.length];
        if (
          current === null ||
          card === undefined ||
          (itemId !== undefined && (card.kind !== 'item' || card.id !== itemId))
        ) {
          return current;
        }
        // The analysis of now, never read again: an item analysed again later comes back.
        const passed = cardToKeep(card, copiedOf(card, entries));
        return { ...current, passed: [...current.passed, passed] };
      }),
    [entries],
  );
  usePassedInFiche(passFront);

  return useMemo(
    () =>
      deck === null || deck.review !== review
        ? null
        : {
            cards: deck.cards,
            front: deck.passed.length,
            pass: () => passFront(),
            back: () =>
              setDeck((current) =>
                current === null || current.passed.length === 0
                  ? current
                  : { ...current, passed: current.passed.slice(0, -1) },
              ),
          },
    [deck, passFront, review],
  );
}

function copiedOf(
  card: DeckCard,
  entries: ReadonlyMap<string, ReviewEntry> | null,
): ReviewEntry['copied'] {
  return card.kind === 'item' ? (entries?.get(card.id)?.copied ?? null) : null;
}

function started(
  review: Review,
  kept: readonly PassedCard[],
  entries: ReadonlyMap<string, ReviewEntry>,
): Start {
  const answered = new Map(review.items.map((item) => [item.id, item.updated_at]));
  return startOf(deckOf(review), kept, (card) =>
    cardToMatch(
      card,
      copiedOf(card, entries),
      card.kind === 'item' ? (answered.get(card.id) ?? null) : null,
    ),
  );
}

/** The copy follows the cards passed: each one that is, or comes back, on this screen. */
function useKeptPassed(deck: Deck | null): void {
  const { keep, drop } = usePassedCards();
  const written = useRef<Deck | null>(null);
  useEffect(() => {
    const before = written.current;
    written.current = deck;
    // Another read starts from what the copy says: nothing to write.
    if (deck === null || before === null || before.review !== deck.review) {
      return;
    }
    for (const card of before.passed.slice(deck.passed.length)) {
      if (card !== null) {
        drop(card.key);
      }
    }
    for (const card of deck.passed.slice(before.passed.length)) {
      if (card !== null) {
        keep(card, deck.review.last_review_at);
      }
    }
  }, [deck, drop, keep]);
}

/**
 * « Bien rangé » pressed in the fiche of a card (review-deck design D7): the card is passed once the
 * review is shown again, not under the fiche that closes.
 */
function usePassedInFiche(pass: (itemId: string) => void): void {
  const settled = useRef<string | null>(null);
  useEffect(
    () =>
      onPassed((itemId) => {
        settled.current = itemId;
      }),
    [],
  );
  useFocusEffect(
    useCallback(() => {
      const itemId = settled.current;
      settled.current = null;
      if (itemId !== null) {
        pass(itemId);
      }
    }, [pass]),
  );
}
