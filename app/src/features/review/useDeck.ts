import {
  useFocusEffect,
  useIsFocused,
  useNavigation,
  type NativeStackNavigationProp,
} from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';

import { onFiled, type FiledEvent } from '@/features/classification/filedEvents';
import type { ReviewEntry } from '@/features/offline/queries';
import { usePassedCards, type PassedCard } from '@/features/offline/usePassedCards';
import { movements } from '@/ui/motion/movements';

import { deckOf, itemCardKey, type DeckCard } from './deck';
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
  /**
   * Shows the next card, only if this one is in front when a key is given. Nothing is sent nor queued
   * (RG-148).
   */
  pass: (key?: string) => void;
  /** Brings the card before back, no longer passed. */
  back: () => void;
  /** To call as « Corriger » opens « Ranger » from a card: filed there, it passes by itself. */
  correcting: (itemId: string) => void;
  /** To call as a finger is laid on the card in front: it does not pass by itself any more. */
  touched: () => void;
};

/** What decides when a card filed in its sheet leaves. */
type Showing = {
  /** `entries` is what the copy holds now: nothing of it is being read. */
  isRead: boolean;
  /** The cards are what the screen shows, not the list. */
  onCards: boolean;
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
  showing: Showing,
): ShownDeck | null {
  const [deck, setDeck] = useState<Deck | null>(null);
  if (review !== undefined && entries !== null && deck?.review !== review) {
    // Set while drawing, as React advises: no card is shown that would then change.
    setDeck({ ...started(review, kept, entries), review });
  }

  useKeptPassed(deck);

  /** Passes the card in front, this one only when a key is given. */
  const passFront = useCallback(
    (key?: string) =>
      setDeck((current) => {
        const card = current?.cards[current.passed.length];
        if (current === null || card === undefined || (key !== undefined && card.key !== key)) {
          return current;
        }
        // The analysis of now, never read again: an item analysed again later comes back.
        const passed = cardToKeep(card, copiedOf(card, entries));
        return { ...current, passed: [...current.passed, passed] };
      }),
    [entries],
  );
  /** Brings the last card passed back. */
  const back = useCallback(
    () =>
      setDeck((current) =>
        current === null || current.passed.length === 0
          ? current
          : { ...current, passed: current.passed.slice(0, -1) },
      ),
    [],
  );
  usePassedInFiche(passFront);
  const { correcting, touched } = usePassedOnceFiled(deck, showing, passFront, back);

  return useMemo(
    () =>
      deck === null || deck.review !== review
        ? null
        : {
            cards: deck.cards,
            front: deck.passed.length,
            pass: passFront,
            back,
            correcting,
            touched,
          },
    [back, correcting, deck, passFront, review, touched],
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

/** The longest a card waits for the closing of the screen it was settled in (ms). */
const CLOSING_TIMEOUT_MS = 800;

/**
 * « Bien rangé » pressed in the fiche of a card (review-deck design D7): the card is passed once the
 * fiche is closed. The review has the focus as soon as it starts to close: the card would leave under
 * it, and take away the view the fiche shrinks into. iOS may never tell the end of the closing.
 */
function usePassedInFiche(pass: (key: string) => void): void {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, undefined>>>();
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
      if (itemId === null) {
        return;
      }
      const leave = () => {
        stop();
        settled.current = null;
        pass(itemCardKey(itemId));
      };
      const late = setTimeout(leave, CLOSING_TIMEOUT_MS);
      const forget = navigation.addListener('transitionEnd', ({ data }) => {
        if (!data.closing) {
          leave();
        }
      });
      const stop = () => {
        clearTimeout(late);
        forget();
      };
      // Left or drawn again meanwhile: it is still to pass the next time.
      return stop;
    }, [navigation, pass]),
  );
}

/**
 * A card filed by its own « Corriger » passes by itself (RG-148, filing-sheet design D7), and comes back
 * if that very filing is undone while it is the last one passed. It waits for its sheet to be gone, by
 * the clock, since iOS does not tell a screen that the one over it is, and for the copy to be read again:
 * it leaves for its new category. Whatever else is done meanwhile, by a finger or by another screen, ends
 * the wait, and the card stays.
 */
function usePassedOnceFiled(
  deck: Deck | null,
  { isRead, onCards }: Showing,
  pass: (key: string) => void,
  back: () => void,
): Pick<ShownDeck, 'correcting' | 'touched'> {
  const isShown = useIsFocused() && onCards;
  /** The card whose « Corriger » was the last thing done here: another object each time. */
  const corrected = useRef<{ itemId: string } | null>(null);
  /** The key of the card to pass. */
  const [filed, setFiled] = useState<string | null>(null);
  /** The key of the card whose own filing « Annuler » undoes: the last filing said, whoever made it. */
  const undoes = useRef<string | null>(null);

  const keyAt = (index: number) => deck?.cards[index]?.key;
  const front = deck?.passed.length ?? 0;
  const waits = filed !== null && isShown && keyAt(front) === filed;

  const told = useEffectEvent((event: FiledEvent) => {
    const key = itemCardKey(event.itemId);
    if (event.kind === 'filed') {
      const own = corrected.current?.itemId === event.itemId;
      undoes.current = own ? key : null;
      // Late under a sheet opened since, that one decides: it may be closed without its button.
      if (own && keyAt(front) === key && (isShown || !event.late)) {
        setFiled(key);
      }
      return;
    }
    setFiled((now) => (now === key ? null : now));
    if (undoes.current === key && keyAt(front - 1) === key) {
      back();
    }
    undoes.current = null;
  });
  useEffect(() => onFiled((event) => told(event)), []);

  useEffect(() => {
    if (!isShown) {
      return;
    }
    const before = corrected.current;
    return () => {
      // Left by another way than « Corriger »: an item filed from there keeps its card.
      if (corrected.current === before) {
        corrected.current = null;
      }
    };
  }, [isShown]);

  const leave = useEffectEvent(() => {
    if (filed !== null) {
      pass(filed);
    }
  });
  const since = useRef(0);
  useEffect(() => {
    if (!waits) {
      return;
    }
    since.current = Date.now();
    return () => setFiled(null);
  }, [waits]);
  useEffect(() => {
    if (!waits) {
      return;
    }
    // A change of the copy starts to be read within `INVALIDATION_GROUP_MS`, before the sheet is gone.
    const lasts = isRead ? movements.sheet.duration : CLOSING_TIMEOUT_MS;
    const timer = setTimeout(() => leave(), since.current + lasts - Date.now());
    return () => clearTimeout(timer);
  }, [isRead, waits]);

  return {
    correcting: useCallback((itemId) => {
      corrected.current = { itemId };
    }, []),
    touched: useCallback(() => {
      corrected.current = null;
      setFiled(null);
    }, []),
  };
}
