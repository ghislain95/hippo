// What the list of an edition knows of its cards, open over it (news-cards design D8, D10): they are
// another screen of the stack, and a route has no result to give back.
import { useSyncExternalStore } from 'react';

/** The line of an event (`storyKey`), and how far down the screen it was, in points. */
type Touched = { readonly key: string; readonly top: number };

/** An event (`storyKey`), or null for the last card, which has none. */
type Place = {
  /** The nearest to its place. */
  readonly front: string | null;
  /** The one the cards rest at, or last did. */
  readonly stopped: string | null;
};

export type OpenCards = Place & {
  /** What was touched to open them; null for a link, and for « Ouvrir ». */
  readonly touched: Touched | null;
  /** Which of all the touches they grew from; 0 when they were pushed, as with reduced motion. */
  readonly grew: number;
  /** « J'ai terminé » was touched on the last card. */
  readonly finished: boolean;
  /** Their screen is gone for the app; iOS has yet to close it, and asks then for what it grew from. */
  readonly left: boolean;
};

const CLOSED = { touched: null, grew: 0, finished: false, left: false };

/**
 * By edition, named by when it was made: one made again has other lines. An edition has one screen of cards
 * at most, which the one of another edition may cover.
 */
const open = new Map<string, OpenCards>();
const listeners = new Set<() => void>();

function change(madeAt: string, next: OpenCards | null): void {
  if (next === null) {
    open.delete(madeAt);
  } else {
    open.set(madeAt, next);
  }
  for (const listener of [...listeners]) {
    listener();
  }
}

/** The same, of cards that are open. */
function add(madeAt: string, told: Partial<OpenCards>): void {
  const cards = open.get(madeAt);
  if (cards !== undefined) {
    change(madeAt, { ...cards, ...told });
  }
}

/** This line is about to open its card. */
export function lineTouched(madeAt: string, touched: Touched): void {
  const { key } = touched;
  change(madeAt, { ...CLOSED, touched, front: key, stopped: key });
}

let touches = 0;

/** And its card grows from it. */
export function lineGrew(madeAt: string): void {
  touches += 1;
  add(madeAt, { grew: touches });
}

/** Where the cards are, each time it changes; the first call tells that they are open. */
export function cardsAt(madeAt: string, place: Place): void {
  change(madeAt, { ...(open.get(madeAt) ?? CLOSED), ...place, left: false });
}

/** Something takes them away: the one in front counts as a stop, wherever they were going (design D5). */
export function cardsHeld(madeAt: string): void {
  const cards = open.get(madeAt);
  if (cards !== undefined && cards.stopped !== cards.front) {
    change(madeAt, { ...cards, stopped: cards.front });
  }
}

export const editionFinished = (madeAt: string): void => add(madeAt, { finished: true });

/** The lists drawn, one for each time: an edition may have its own on two pages of the stack. */
const lists = new Set<{ readonly madeAt: string }>();
const hasList = (madeAt: string) => [...lists].some((list) => list.madeAt === madeAt);

/** A list of this edition is drawn, until the function it gives back is called. */
export function listDrawn(madeAt: string): () => void {
  const list = { madeAt };
  lists.add(list);
  return () => {
    lists.delete(list);
    if (!hasList(madeAt)) {
      change(madeAt, null);
    }
  };
}

/** Their screen is gone for the app. Without a list under it, nothing is waited for. */
export function cardsLeft(madeAt: string): void {
  if (!hasList(madeAt)) {
    change(madeAt, null);
    return;
  }
  cardsHeld(madeAt);
  add(madeAt, { left: true });
}

/** And for iOS: nothing more goes back into a line. */
export function listIsBack(madeAt: string): void {
  if (open.get(madeAt)?.left === true) {
    change(madeAt, null);
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * What `select` reads of the cards of an edition, null without any: draws again only when it changes, so it
 * gives back a value, or what it was given, never a new object.
 */
export const useOpenCards = <T>(
  madeAt: string | undefined,
  select: (cards: OpenCards | null) => T,
): T =>
  useSyncExternalStore(subscribe, () =>
    select(madeAt === undefined ? null : (open.get(madeAt) ?? null)),
  );
