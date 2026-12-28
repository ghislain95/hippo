// What is done to the cards of a review, one thing after the other, and how it is undone (RG-148,
// review-later design D1). Pure; every transition is told by the key of its card, never by a place.
import type { PassedCard } from '@/features/offline/passedCards';

import type { DeckCard } from './deck';
import type { Start } from './passedCards';

/** What « Précédente » undoes: a card passed, put under the others, or laid aside until the end. */
type Step = { kind: 'passed' | 'later' | 'aside'; key: string };

/** The last thing done, for the pile to move and for what is said of it: another object each time. */
export type Done =
  | { kind: Step['kind'] | `${Step['kind']}Undone`; key: string }
  /** It left the review; `seen`: it was the one in front. */
  | { kind: 'deleted' | 'asked'; key: string; seen: boolean };

export type Pile = Start & {
  /** The keys of the cards put off, whose card says so. */
  marked: ReadonlySet<string>;
  /** Put off again, or alone: they wait for the last page, out of `cards`. */
  aside: readonly DeckCard[];
  /** The last one at the end. */
  steps: readonly Step[];
  /** The keys of the cards of the items that left the review: deleted, or to be analysed again. */
  left: ReadonlySet<string>;
  /** What is kept of those to be analysed again tonight: they are not to see before. */
  asked: readonly PassedCard[];
  last: Done | null;
};

/** The pile of a review as it opens: what was passed before can come back too. */
export function startPile({ cards, passed }: Start): Pile {
  return {
    cards,
    passed,
    marked: new Set(),
    aside: [],
    steps: cards.slice(0, passed.length).map(({ key }) => ({ kind: 'passed', key })),
    left: new Set(),
    asked: [],
    last: null,
  };
}

/** The card shown; undefined after the last one. */
export const frontOf = ({ cards, passed }: Pick<Pile, 'cards' | 'passed'>): DeckCard | undefined =>
  cards[passed.length];

const having = (keys: ReadonlySet<string>, key: string) => new Set([...keys, key]);
const without = (keys: ReadonlySet<string>, key: string) =>
  new Set([...keys].filter((one) => one !== key));
const others = <Keyed extends { key: string }>(all: readonly Keyed[], key: string) =>
  all.filter((one) => one.key !== key);

/** Passes the card in front; `kept`: what the copy keeps of it (`cardToKeep`). */
export function pass(pile: Pile, kept: PassedCard | null): Pile {
  const front = frontOf(pile);
  if (front === undefined) {
    return pile;
  }
  const step = { kind: 'passed', key: front.key } as const;
  return {
    ...pile,
    passed: [...pile.passed, kept],
    steps: [...pile.steps, step],
    last: step,
  };
}

/**
 * Puts the card in front under the others; laid aside until the last page when it was put off before,
 * or when there is no other to put it under.
 */
export function putOff(pile: Pile): Pile {
  const front = frontOf(pile);
  if (front === undefined) {
    return pile;
  }
  const { key } = front;
  const alone = pile.cards.length === pile.passed.length + 1;
  const cards = others(pile.cards, key);
  if (alone || pile.marked.has(key)) {
    const step = { kind: 'aside', key } as const;
    const aside = [...pile.aside, front];
    return { ...pile, cards, aside, steps: [...pile.steps, step], last: step };
  }
  const step = { kind: 'later', key } as const;
  return {
    ...pile,
    cards: [...cards, front],
    marked: having(pile.marked, key),
    steps: [...pile.steps, step],
    last: step,
  };
}

/** « Précédente »: undoes the last thing done, its card in front again as it was. */
export function undo(pile: Pile): Pile {
  const step = pile.steps.at(-1);
  if (step === undefined) {
    return pile;
  }
  const { kind, key } = step;
  const undone = {
    ...pile,
    steps: pile.steps.slice(0, -1),
    last: { kind: `${kind}Undone`, key } as const,
  };
  if (kind === 'passed') {
    return { ...undone, passed: pile.passed.slice(0, -1) };
  }
  const place = pile.passed.length;
  const back = [...pile.cards, ...pile.aside].filter((card) => card.key === key);
  const cards = others(pile.cards, key);
  return {
    ...undone,
    cards: [...cards.slice(0, place), ...back, ...cards.slice(place)],
    ...(kind === 'later'
      ? { marked: without(pile.marked, key) }
      : { aside: others(pile.aside, key) }),
  };
}

/**
 * Takes the card of an item that left the review away, wherever it is: with it goes all that was done
 * of it. `kept`: what the copy keeps of an item to be analysed again tonight (`cardToKeep`).
 */
export function leave(
  pile: Pile,
  key: string,
  why: 'deleted' | 'asked',
  kept: PassedCard | null = null,
): Pile {
  const at = pile.cards.findIndex((card) => card.key === key);
  if (at === -1 && !pile.aside.some((card) => card.key === key)) {
    return pile;
  }
  return {
    cards: others(pile.cards, key),
    passed: pile.passed.filter((_, index) => index !== at),
    marked: without(pile.marked, key),
    aside: others(pile.aside, key),
    steps: others(pile.steps, key),
    left: having(pile.left, key),
    asked: why === 'deleted' || kept === null ? pile.asked : [...pile.asked, kept],
    last: { kind: why, key, seen: at === pile.passed.length },
  };
}
