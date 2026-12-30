import type { ShoppingRow } from './rows';
import { forRecipesText, listTexts } from './texts';

/** What is written on the sea of the list (bare-screens design D2). */
export type SeaText = {
  /** What it says; its title rolls from a number to the next, and turns from one of these to another. */
  kind: 'left' | 'taken' | 'nothing' | 'notReceived';
  /** How many rows are left to take; null when the title is no count. */
  left: number | null;
  /** The title, or what follows the number. */
  title: string;
  /** Under it: how many recipes the list is for; null without any. */
  detail: string | null;
};

/**
 * What the sea says of the list, from its rows as the ticks make them. The recipes are those of the whole
 * list, what is in the basket included: the line stays from the first tick to the last, and nothing moves
 * under the finger. A list never received says so alone, whatever was typed in it.
 */
export function seaText(rows: readonly ShoppingRow[], received: boolean): SeaText {
  if (!received) {
    return { kind: 'notReceived', left: null, title: listTexts.notReceived, detail: null };
  }
  if (rows.length === 0) {
    return { kind: 'nothing', left: null, title: listTexts.nothing, detail: null };
  }
  const recipes = new Set(rows.flatMap(({ recipes: own }) => own.map(({ id }) => id))).size;
  const detail = recipes === 0 ? null : forRecipesText(recipes);
  const left = rows.filter(({ ticked }) => !ticked).length;
  return left === 0
    ? { kind: 'taken', left: null, title: listTexts.allTaken, detail }
    : { kind: 'left', left, title: listTexts.toTake, detail };
}
