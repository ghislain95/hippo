import { replaceEqualDeep } from '@tanstack/react-query';
import { useDeferredValue, useMemo, useState } from 'react';

import { flattenTree, type CategoryRowOfTree } from '@/features/offline/categoryTree';
import {
  countItems,
  listCategories,
  listDates,
  listItems,
  putsPinnedFirst,
  type LibraryEntry,
  type ListDate,
} from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { useNow } from '@/ui/useNow';

import { bandKeyOf, bandsOf, PINNED_BAND, type Band } from './bands';
import { hasFilter, hasSearch } from './filters';
import type { ListPage } from './LibraryFilters';
import { itemFiltersOf } from './scope';

/** The items read at first, then as many more each time the end of the list is reached. */
export const LIST_STEP = 50;

/** A title of band, or an item; `first` and `last` of the surface it is drawn on. */
export type ListRow =
  | { key: string; band: Band }
  | { key: string; band: null; entry: LibraryEntry; first: boolean; last: boolean };

/** What the copy answered for a list. */
type Answer = {
  /** What was asked for, how many items included: with the same, a row that is missing has left. */
  asked: string;
  entries: LibraryEntry[];
  /** The date of every item of the list; null during a search, which has no bands. */
  dates: ListDate[] | null;
  /** Without it (À trier, RG-77), a pinned item is in the band of its date. */
  pinnedFirst: boolean;
  /** The number of items of the list, read or not yet. */
  count: number;
  /** A search or a filter was asked for. */
  narrowed: boolean;
  q: string;
  /** The category the list names, where it is now, if the copy holds it. */
  category: CategoryRowOfTree | null;
  /** The subcategory listed, if it is still directly under the category. */
  narrowedTo: number | null;
  /** The copy holds no item at all. */
  emptyCopy: boolean;
};

export type ShownList = Omit<Answer, 'entries' | 'dates' | 'pinnedFirst'> & {
  rows: ListRow[];
  /** The copy answered for this list, or for what it was just before. */
  answered: boolean;
  unavailable: boolean;
  /**
   * The rows answer the filters and the search as they are; or neither the answer before nor what is
   * being read has any: « Aucun résultat » is not drawn again at each letter.
   */
  settled: boolean;
  /** Lists the next items, if any. */
  more: () => void;
};

const NOTHING: Answer = {
  asked: '',
  entries: [],
  dates: [],
  pinnedFirst: true,
  count: 0,
  narrowed: false,
  q: '',
  category: null,
  narrowedTo: null,
  emptyCopy: false,
};

/**
 * A list of the library, its numbers and its bands: one read of the copy with a growing limit, not
 * pages by offset, so that a copy that moves can neither repeat nor skip an item (library design
 * D4, library-shelves design D6). With `results`, the list is that of a search alone: nothing is read,
 * nor given, without a text, and what another search found is not given once that one was left.
 */
export function useList(
  current: ListPage,
  { results = false }: { results?: boolean } = {},
): ShownList {
  const now = useNow();
  // The typing stays ahead of the list.
  const page = useDeferredValue(current);
  const [growth, setGrowth] = useState({ page, limit: LIST_STEP });
  // Another list starts again from its first items.
  const limit = growth.page === page ? growth.limit : LIST_STEP;
  const { scope, narrowedTo } = page;

  const query = useCopyQuery(
    ['list', scope, narrowedTo, itemFiltersOf(scope, narrowedTo, page), limit],
    async (db): Promise<Answer> => {
      const tree = scope.kind === 'category' ? flattenTree(await listCategories(db)) : [];
      const category =
        tree.find((row) => scope.kind === 'category' && row.category.id === scope.id) ?? null;
      // One moved elsewhere gives way to the whole category (design D3).
      const under = category?.category.subcategories.some((sub) => sub.id === narrowedTo);
      const shownUnder = under ? narrowedTo : null;
      const asked = itemFiltersOf(scope, shownUnder, page);
      const entries = await listItems(db, { ...asked, limit });
      const dates = hasSearch(page) ? null : await listDates(db, asked);
      return {
        asked: JSON.stringify([asked, limit]),
        entries,
        dates,
        pinnedFirst: putsPinnedFirst(asked),
        count: dates?.length ?? (await countItems(db, asked)),
        narrowed: hasSearch(page) || hasFilter(page),
        q: asked.q ?? '',
        category,
        narrowedTo: shownUnder,
        emptyCopy: entries.length === 0 && (await countItems(db)) === 0,
      };
    },
    // Of the page read, not of the one typed: it has no text yet at the first letter.
    { enabled: !results || hasSearch(page), share: sharedById },
  );
  // Left: TanStack still gives what it found while the next search is read.
  const [left, setLeft] = useState<Answer | undefined>(undefined);
  if (results && !hasSearch(current) && query.value !== left) {
    setLeft(query.value);
  }
  const given =
    results && (query.value?.q === '' || (query.value === left && !query.answered))
      ? undefined
      : query.value;
  const { entries, dates, pinnedFirst, ...answer } = given ?? NOTHING;
  const stillNothing =
    given?.narrowed === true && entries.length === 0 && (hasSearch(current) || hasFilter(current));
  const rows = useMemo(
    () => rowsOf({ entries, dates, pinnedFirst, count: answer.count }, now),
    [entries, dates, pinnedFirst, answer.count, now],
  );

  return {
    ...answer,
    rows,
    answered: given !== undefined,
    unavailable: query.unavailable,
    settled: (query.settled && page === current) || stillNothing,
    more: () => {
      // Not while the items are those of another list; a list being read again counts, as it is
      // asked for once only.
      if (query.answered && entries.length >= limit) {
        setGrowth({ page, limit: limit + LIST_STEP });
      }
    },
  };
}

/**
 * The answer, with the entries of the one before that did not change: found by id, as an item that
 * leaves the list or goes to another band moves all those after it, whose rows would be drawn again
 * (signs-and-gestures design D6).
 */
function sharedById(before: Answer, now: Answer): Answer {
  const known = new Map(before.entries.map((entry) => [entry.summary.id, entry]));
  const entries = now.entries.map((entry) => replaceEqualDeep(known.get(entry.summary.id), entry));
  const same =
    entries.length === before.entries.length &&
    entries.every((entry, index) => entry === before.entries[index]);
  // Once shared, the entries are not compared again by their place.
  const was = { ...before, entries: null };
  const rest = replaceEqualDeep(was, { ...now, entries: null });
  return same && rest === was ? before : { ...rest, entries: same ? before.entries : entries };
}

/** The items read so far under the titles of their bands; alone during a search. */
function rowsOf(
  {
    entries,
    dates,
    pinnedFirst,
    count,
  }: Pick<Answer, 'entries' | 'dates' | 'pinnedFirst' | 'count'>,
  now: number,
): ListRow[] {
  const dated = ({ pinned, createdMs }: ListDate) => ({ pinned: pinned && pinnedFirst, createdMs });
  const bands = new Map(bandsOf((dates ?? []).map(dated), now).map((band) => [band.key, band]));
  const keys = entries.map(({ summary }) =>
    dates === null
      ? ''
      : bandKeyOf(
          dated({ pinned: summary.is_pinned, createdMs: Date.parse(summary.created_at) }),
          now,
        ),
  );
  return entries.flatMap((entry, index): ListRow[] => {
    const key = keys[index] ?? '';
    const band = bands.get(key);
    const first = index === 0 || keys[index - 1] !== key;
    // The last one read is the last of its surface only when nothing more comes.
    const last = index === entries.length - 1 ? entries.length >= count : keys[index + 1] !== key;
    // One just pinned leaves its place and comes in another: it is not the same row.
    const { id } = entry.summary;
    const row = { key: key === PINNED_BAND ? `pinned-${id}` : id, band: null, entry, first, last };
    return first && band !== undefined ? [{ key: `band-${key}`, band }, row] : [row];
  });
}
