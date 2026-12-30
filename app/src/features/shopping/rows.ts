import type { ShoppingLine } from '@/features/offline/shopping';
import { isKept, quantityKind, totalText, type Share } from '@/features/recipe/quantity';
import { NO_BREAK_SPACE } from '@/features/library/itemText';

import { capitalised, nameKey } from './names';
import { listTexts, shortTitle } from './texts';

/** What the list shows on one row: every line of an ingredient whose quantities add up. */
export type ShoppingRow = {
  key: string;
  name: string;
  /** The ids of its lines. */
  ids: string[];
  /** What to buy; empty when no line says it. */
  amount: string;
  /** Where it comes from, with the part of each once they are several or differ from the total. */
  detail: string;
  /** The same with the titles whole, for VoiceOver. */
  detailLabel: string;
  /** Whether its lines are ticked: a row never holds both kinds. */
  ticked: boolean;
  /** Whether it is drawn in the basket: one just ticked is still where it was (`useTicks`). */
  inBasket: boolean;
  recipes: { id: string; title: string }[];
};

/** Whether a line is drawn in the basket, by its id, where that is not what its tick says. */
export type Places = ReadonlyMap<string, boolean>;

/**
 * The rows left to buy, then those of the basket, each in the order of their first line (design D4).
 * An ingredient another recipe asks for again has one of each: what is bought is not bought twice.
 */
export function shoppingRows(lines: readonly ShoppingLine[], places?: Places): ShoppingRow[] {
  return [false, true].flatMap((inBasket) =>
    rowsAmong(
      lines.filter((line) => (places?.get(line.id) ?? line.ticked) === inBasket),
      inBasket,
    ),
  );
}

function rowsAmong(lines: readonly ShoppingLine[], inBasket: boolean): ShoppingRow[] {
  const keyOf = ({ name, quantity }: ShoppingLine) =>
    quantity === null ? nameKey(name) : `${nameKey(name)} | ${quantityKind(quantity, name)}`;
  /** The first row of each name: a line without quantity joins it. */
  const firstRows = new Map<string, string>();
  for (const line of lines) {
    const name = nameKey(line.name);
    if (line.quantity !== null && !firstRows.has(name)) {
      firstRows.set(name, keyOf(line));
    }
  }
  const rows = groupBy(lines, (line) => {
    const key = keyOf(line);
    return line.quantity === null ? (firstRows.get(key) ?? key) : key;
  });
  return [...rows].map(([key, own]) => rowOf(key, own, inBasket));
}

function rowOf(key: string, lines: readonly ShoppingLine[], inBasket: boolean): ShoppingRow {
  const amount = totalText(sharesOf(lines), { toBuy: true });
  const sources = [...groupBy(lines, ({ item_id: id }) => id)];
  const detailWith = (titleOf: (title: string) => string) =>
    sources
      .map(([, own]) => {
        const shares = asWritten(sharesOf(own));
        const part = totalText(shares, { toBuy: false });
        const title = titleOf(own[0]?.recipe_title ?? listTexts.byHand);
        if (shares.some(isKept)) {
          return `${title}, ${listTexts.kept}`;
        }
        return part === '' || (sources.length === 1 && part === amount)
          ? title
          : // « 4 oz » is never cut at the end of a line.
            `${title}${NO_BREAK_SPACE}${part.replace(/(?<=\p{N}) /gu, NO_BREAK_SPACE)}`;
      })
      .join(' · ');
  return {
    key: `${key} | ${inBasket ? 'basket' : 'left'}`,
    name: capitalised(lines[0]?.name ?? ''),
    ids: lines.map(({ id }) => id),
    amount,
    detail: detailWith(shortTitle),
    detailLabel: detailWith((title) => title),
    ticked: lines.every((line) => line.ticked),
    inBasket,
    recipes: sources.flatMap(([id, own]) =>
      id === null ? [] : [{ id, title: own[0]?.recipe_title ?? '' }],
    ),
  };
}

/** With their names: an American measure counts in metric (RG-166). */
function sharesOf(lines: readonly ShoppingLine[]): Required<Share>[] {
  return lines.flatMap(({ name, quantity, factor }) =>
    quantity === null ? [] : [{ text: quantity, factor: factor ?? 1, name }],
  );
}

/** The part of one recipe in the measure it is written in, unless it has two: « 100 g » and « 1 tasse ». */
function asWritten(shares: readonly Required<Share>[]): readonly Share[] {
  const kinds = new Set(shares.map(({ text }) => quantityKind(text)));
  return kinds.size > 1 ? shares : shares.map(({ text, factor }) => ({ text, factor }));
}

function groupBy<K>(
  lines: readonly ShoppingLine[],
  keyOf: (line: ShoppingLine) => K,
): Map<K, ShoppingLine[]> {
  const groups = new Map<K, ShoppingLine[]>();
  for (const line of lines) {
    const key = keyOf(line);
    groups.set(key, [...(groups.get(key) ?? []), line]);
  }
  return groups;
}
