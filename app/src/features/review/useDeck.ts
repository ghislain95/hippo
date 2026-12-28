import { useIsFocused, useNavigation, type NativeStackNavigationProp } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';

import { onFiled, type FiledEvent } from '@/features/classification/filedEvents';
import { onItem, type ItemEvent } from '@/features/fiche/itemEvents';
import type { ReviewEntry } from '@/features/offline/queries';
import { usePassedCards, type PassedCard } from '@/features/offline/usePassedCards';
import { movements } from '@/ui/motion/movements';

import { frontOf, leave, pass, putOff, startPile, undo, type Done, type Pile } from './cardSteps';
import { deckOf, itemCardKey, type DeckCard } from './deck';
import { cardToKeep, cardToMatch, startOf, type Start } from './passedCards';
import { onSettled, type SettledEvent } from './passedEvents';
import type { Review } from './useReview';

type Deck = {
  /** The read it was made from: another one makes another deck. */
  review: Review;
  pile: Pile;
  /** How many times another card came in front. */
  turns: number;
};

export type ShownDeck = {
  /** Those of the pile: the ones laid aside are not in it. */
  cards: readonly DeckCard[];
  /** The place of the card shown, from 0; the last page after them all. */
  front: number;
  /** How many cards the review has, those laid aside included. */
  count: number;
  /** How many wait for the last page. */
  aside: number;
  /** The keys of the cards put off, and of those of the items that left the review. */
  marked: ReadonlySet<string>;
  left: ReadonlySet<string>;
  /** The last thing done, another object each time; null before any. */
  last: Done | null;
  turns: number;
  /** Something can be undone. */
  canGoBack: boolean;
  /**
   * Shows the next card, only if this one is in front when a key is given. Nothing is sent nor queued
   * (RG-148).
   */
  pass: (key?: string) => void;
  /** « Plus tard »: puts the card in front under the others, or lays it aside. The same of `key`. */
  later: (key?: string) => void;
  /** Undoes the last thing done to a card. */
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
 * made once per read, when the copy has said what it holds (`entries`), and only what is done to a card
 * moves it (`cardSteps`). The cards passed start from those the copy kept (`kept`), which follows at each
 * change. Null until then.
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
    setDeck({ review, pile: startPile(started(review, kept, entries)), turns: 0 });
  }

  useKeptPassed(deck);

  /** Does this to the pile, only while the card of `key` is in front when one is given. */
  const act = useCallback(
    (next: (pile: Pile) => Pile, key?: string) =>
      setDeck((current) => {
        const front = current === null ? undefined : frontOf(current.pile);
        if (current === null || (key !== undefined && front?.key !== key)) {
          return current;
        }
        const pile = next(current.pile);
        const turns = current.turns + (frontOf(pile) === front ? 0 : 1);
        return pile === current.pile ? current : { ...current, pile, turns };
      }),
    [],
  );
  // The analysis of now, never read again: an item analysed again later comes back.
  const keptOf = useCallback(
    (card: DeckCard | undefined) =>
      card === undefined ? null : cardToKeep(card, copiedOf(card, entries)),
    [entries],
  );
  const passFront = useCallback(
    (key?: string) => act((pile) => pass(pile, keptOf(frontOf(pile))), key),
    [act, keptOf],
  );
  const later = useCallback((key?: string) => act(putOff, key), [act]);
  const back = useCallback(() => act(undo), [act]);
  useSettledInFiche(({ itemId, kind }) => {
    const key = itemCardKey(itemId);
    if (kind === 'passed') {
      passFront(key);
    } else if (kind === 'later') {
      later(key);
    } else if (kind === 'deleted') {
      act((pile) => leave(pile, key, 'deleted'));
    } else {
      act((pile) => leave(pile, key, 'asked', keptOf({ kind: 'item', key, id: itemId })));
    }
  });
  const { correcting, touched } = usePassedOnceFiled(deck?.pile, showing, passFront, back);

  return useMemo(
    () =>
      deck === null || deck.review !== review
        ? null
        : {
            cards: deck.pile.cards,
            front: deck.pile.passed.length,
            count: deck.pile.cards.length + deck.pile.aside.length,
            aside: deck.pile.aside.length,
            marked: deck.pile.marked,
            left: deck.pile.left,
            last: deck.pile.last,
            turns: deck.turns,
            canGoBack: deck.pile.steps.length > 0,
            pass: passFront,
            later,
            back,
            correcting,
            touched,
          },
    [back, correcting, deck, later, passFront, review, touched],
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

/** What the copy keeps of a pile, by key: a card may leave from anywhere among those passed. */
const keptIn = ({ passed, asked }: Pile) =>
  new Map([...passed, ...asked].flatMap((card) => (card === null ? [] : [[card.key, card]])));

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
    const [was, is] = [keptIn(before.pile), keptIn(deck.pile)];
    for (const key of was.keys()) {
      if (!is.has(key)) {
        drop(key);
      }
    }
    for (const card of is.values()) {
      if (was.get(card.key)?.analyzedMs !== card.analyzedMs) {
        keep(card, deck.review.last_review_at);
      }
    }
  }, [deck, drop, keep]);
}

/** The longest a card waits for the closing of the screen it was settled in (ms). */
const CLOSING_TIMEOUT_MS = 800;

/**
 * What was settled in the fiche of a card (review-deck design D7, review-later design D3): « Bien rangé »,
 * « Plus tard », a deletion, an analysis asked for tonight. It is done here once the fiche is closed: the
 * review has the focus as soon as it starts to close, and the card would leave under it, and take away the
 * view the fiche shrinks into. iOS may never tell the end of the closing. Told later, the fiche left
 * before the server answered, it is done at once.
 */
function useSettledInFiche(settle: (event: SettledEvent | ItemEvent) => void): void {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, undefined>>>();
  const isFocused = useIsFocused();
  /** By item, the last thing done of each. */
  const waiting = useRef(new Map<string, SettledEvent | ItemEvent>());
  /** The review is the screen shown, and nothing closes over it any more. */
  const uncovered = useRef(false);
  const settleAll = useEffectEvent(() => {
    const events = [...waiting.current.values()];
    waiting.current.clear();
    events.forEach(settle);
  });
  useEffect(() => {
    const toldItem = (event: SettledEvent | ItemEvent) => {
      waiting.current.set(event.itemId, event);
      if (uncovered.current) {
        settleAll();
      }
    };
    const toldCard = (event: SettledEvent) => {
      const before = waiting.current.get(event.itemId)?.kind;
      // Its item has left the review: whatever is done to its card since changes nothing.
      if (before !== 'deleted' && before !== 'analysisAsked') {
        toldItem(event);
      }
    };
    const stops = [onSettled(toldCard), onItem(toldItem)];
    return () => stops.forEach((stop) => stop());
  }, []);
  useEffect(() => {
    if (!isFocused) {
      return;
    }
    const done = () => {
      stop();
      uncovered.current = true;
      settleAll();
    };
    const late = setTimeout(done, CLOSING_TIMEOUT_MS);
    const forget = navigation.addListener('transitionEnd', ({ data }) => {
      if (!data.closing) {
        done();
      }
    });
    const stop = () => {
      clearTimeout(late);
      forget();
    };
    // Left meanwhile: it is still to do the next time.
    return () => {
      stop();
      uncovered.current = false;
    };
  }, [isFocused, navigation]);
}

/**
 * A card filed by its own « Corriger » passes by itself (RG-148, filing-sheet design D7), and comes back
 * if that very filing is undone while it is the last one passed. It waits for its sheet to be gone, by
 * the clock, since iOS does not tell a screen that the one over it is, and for the copy to be read again:
 * it leaves for its new category. Whatever else is done meanwhile, by a finger or by another screen, ends
 * the wait, and the card stays.
 */
function usePassedOnceFiled(
  pile: Pile | undefined,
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

  const front = pile === undefined ? undefined : frontOf(pile)?.key;
  const lastStep = pile?.steps.at(-1);
  const waits = filed !== null && isShown && front === filed;

  const told = useEffectEvent((event: FiledEvent) => {
    const key = itemCardKey(event.itemId);
    if (event.kind === 'filed') {
      const own = corrected.current?.itemId === event.itemId;
      undoes.current = own ? key : null;
      // Late under a sheet opened since, that one decides: it may be closed without its button.
      if (own && front === key && (isShown || !event.late)) {
        setFiled(key);
      }
      return;
    }
    setFiled((now) => (now === key ? null : now));
    if (undoes.current === key && lastStep?.kind === 'passed' && lastStep.key === key) {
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
