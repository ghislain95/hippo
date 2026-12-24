import type { components } from '@/api/schema.gen';
import { NO_FILTER } from '@/features/library/filters';
import { itemFiltersOf, type ListScope } from '@/features/library/scope';
import type { CategoryNode } from '@/features/offline/categoryTree';
import {
  countItems,
  holdsFiche,
  listCategories,
  listContentTypes,
  listTags,
} from '@/features/offline/queries';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';

/** A list the shelves count and open by its own name (RG-131). */
export type ShortcutKind = Exclude<ListScope['kind'], 'category' | 'type' | 'tag' | 'period'>;

export type Shelves = {
  /** The number of items of each shortcut. */
  counts: Record<ShortcutKind, number>;
  /** Whether « Plonger » has something to show (RG-152). */
  dives: boolean;
  /** The tree: the roots, each with those under it, siblings in the order of the user (RG-132). */
  categories: CategoryNode[];
  types: components['schemas']['ContentType'][];
  /** Every tag of the copy, those carried by no item included (merge targets). */
  tags: components['schemas']['Tag'][];
};

/** What the shelves show, read together from the copy (library-shelves design D10). */
export function useShelves(): CopyQuery<Shelves> {
  return useCopyQuery(['shelves'], async (db) => {
    // The request of the list itself: a number and its list cannot disagree.
    const count = (kind: ShortcutKind) => countItems(db, itemFiltersOf({ kind }, null, NO_FILTER));
    return {
      counts: {
        toRead: await count('toRead'),
        inProgress: await count('inProgress'),
        pinned: await count('pinned'),
        unsorted: await count('unsorted'),
        all: await count('all'),
      },
      dives: await holdsFiche(db),
      categories: await listCategories(db),
      types: await listContentTypes(db),
      tags: await listTags(db),
    };
  });
}
