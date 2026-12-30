import { useCallback, useState } from 'react';

/** A row of a list whose rows fold: one that leaves is still there, closing. */
export type FoldedRow<T> = {
  key: string;
  item: T;
  open: boolean;
  /** It came to a list that was there: it unfolds when it is first drawn. */
  appears: boolean;
};

/**
 * The rows to draw once a list has changed: its own, in its order, and those that left it, each still
 * after the one it followed, for as long as they fold. Another list altogether (another filter, what a
 * first read brings) takes the place of the first at once: nothing in it is a row that came or left.
 */
export function rowsAfter<T>(
  before: readonly FoldedRow<T>[],
  items: readonly T[],
  keyOf: (item: T) => string,
  still: boolean,
): FoldedRow<T>[] {
  const next = new Set(items.map(keyOf));
  const known = new Map(before.map((row) => [row.key, row]));
  const same = before.some(({ key, open }) => open && next.has(key));
  const alone = items.length <= 1 && before.filter(({ open }) => open).length <= 1;
  const all = (moves: boolean) =>
    items.map((item) => {
      const key = keyOf(item);
      const was = known.get(key);
      return { key, item, open: true, appears: moves && (was === undefined || was.appears) };
    });
  if (still || !(same || alone)) {
    return all(false);
  }
  const leaving = new Map<string | null, FoldedRow<T>[]>();
  let after: string | null = null;
  for (const row of before) {
    if (next.has(row.key)) {
      after = row.key;
    } else {
      leaving.set(after, [...(leaving.get(after) ?? []), { ...row, open: false, appears: false }]);
    }
  }
  return [
    ...(leaving.get(null) ?? []),
    ...all(true).flatMap((row) => [row, ...(leaving.get(row.key) ?? [])]),
  ];
}

/**
 * How many rows may come and leave together. More is a sync that brings a lot, not one thing done: they are
 * there at once, as moving them all would cost a layout of each at every image.
 */
export const MOST_MOVED = 8;

/** How many rows one list has and not the other. */
export function movedBetween<T>(
  before: readonly T[],
  now: readonly T[],
  keyOf: (item: T) => string,
): number {
  const known = new Set(before.map(keyOf));
  const kept = now.filter((item) => known.has(keyOf(item))).length;
  return before.length + now.length - 2 * kept;
}

type Options = {
  /** The rows of now take the place of the others at once. */
  still?: boolean;
  /** Which list it is, as its filter or its search: another one takes the place of the first at once. */
  of?: unknown;
  /** How many may come and leave together, where one touch unfolds a whole branch of rows. */
  most?: number;
};

/**
 * The rows of a list that folds the ones that leave it and unfolds the ones that come: each is drawn in a
 * `Fold`, told `open` and `appears`, whose `onSettled` calls `settled`. Of what stays, `item` is the one of
 * now; of what leaves, the last one it was. `items` keeps its identity while nothing in it changes.
 */
export function useFoldedRows<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  { still = false, of, most = MOST_MOVED }: Options = {},
): { rows: FoldedRow<T>[]; settled: (key: string, open: boolean) => void } {
  // In one state with what it was made from: React may forget what a drawing set while a row settles, and
  // it is then made again. Apart, the rows would stay those of before.
  const [held, setHeld] = useState(() => ({
    items,
    of,
    rows: rowsAfter<T>([], items, keyOf, true),
  }));
  let { rows } = held;
  if (held.items !== items || held.of !== of) {
    const atOnce = still || held.of !== of || movedBetween(held.items, items, keyOf) > most;
    rows = rowsAfter(rows, items, keyOf, atOnce);
    setHeld({ items, of, rows });
  }
  const settled = useCallback(
    (key: string, open: boolean) =>
      setHeld((now) => {
        const row = now.rows.find((one) => one.key === key);
        // It may have come back, or left, since the movement that ends here started.
        if (row === undefined || row.open !== open || (open && !row.appears)) {
          return now;
        }
        return {
          ...now,
          rows: open
            ? now.rows.map((one) => (one === row ? { ...one, appears: false } : one))
            : now.rows.filter((one) => one !== row),
        };
      }),
    [],
  );
  return { rows, settled };
}
