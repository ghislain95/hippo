import type { components } from '@/api/schema.gen';
import { oneLine } from '@/features/classification/names';
import type { ItemFilters } from '@/features/offline/queries';

import type { Period } from './bands';
import { hasSearch, type LibraryFilterState } from './filters';

type ReadStatus = components['schemas']['ReadStatus'];

/**
 * What a list of the library was opened on (RG-131): its title, never one of its active filters
 * (library-shelves design D2). A category, a type or a tag keeps its name, for a list whose target
 * is no longer in the copy.
 */
export type ListScope =
  | { kind: 'all' | 'toRead' | 'inProgress' | 'pinned' | 'unsorted' }
  | {
      kind: 'category';
      id: number;
      name: string;
      /** The one it displays where it was opened: its page has it before the copy is read. */
      colour: string;
    }
  | { kind: 'type'; id: string; name: string }
  | { kind: 'tag'; id: number; name: string }
  // Of « Plonger » (RG-152), as it was when it was opened: its title and its dates go together.
  | ({ kind: 'period'; title: string } & Period);

export const ALL_ITEMS: ListScope = { kind: 'all' };

export function scopeTitle(scope: ListScope): string {
  switch (scope.kind) {
    case 'all':
      return 'Tous les éléments';
    case 'toRead':
      return 'À lire';
    case 'inProgress':
      return 'En cours';
    case 'pinned':
      return 'Épinglés';
    case 'unsorted':
      return 'À trier';
    case 'period':
      return scope.title;
    default:
      return oneLine(scope.name);
  }
}

/** The reading status a list names, if it names one. */
function readStatusOf(scope: ListScope): ReadStatus | null {
  return scope.kind === 'toRead' ? 'to_read' : scope.kind === 'inProgress' ? 'in_progress' : null;
}

/**
 * What the copy is asked for: what the list names, or the subcategory it is narrowed to, then its
 * filters. A number of the shelves and its list are the same request (design D10).
 */
export function itemFiltersOf(
  scope: ListScope,
  narrowedTo: number | null,
  filters: LibraryFilterState,
): ItemFilters {
  const tagIds = filters.tags.map((tag) => tag.id);
  return {
    q: hasSearch(filters) ? filters.q : undefined,
    pinned: scope.kind === 'pinned' || filters.pinned,
    unsorted: scope.kind === 'unsorted' || filters.unsorted,
    readStatus: readStatusOf(scope) ?? filters.readStatus ?? undefined,
    type: scope.kind === 'type' ? scope.id : filters.type?.id,
    categoryId: scope.kind === 'category' ? (narrowedTo ?? scope.id) : filters.category?.id,
    tagIds: scope.kind === 'tag' ? [scope.id, ...tagIds] : tagIds,
    capturedFrom: scope.kind === 'period' ? scope.from : undefined,
    capturedBefore: scope.kind === 'period' ? (scope.before ?? undefined) : undefined,
    pinnedFirst: true,
  };
}

/** The filters the sheet of a list offers. */
export type Offered = {
  pinned: boolean;
  readStatus: boolean;
  unsorted: boolean;
  category: boolean;
  type: boolean;
  tags: boolean;
  /** The tag the list names, left out of their choice. */
  exceptTag: number | null;
};

/** The sheet leaves out what the list names: it would repeat its title or contradict it. */
export function offeredBy(scope: ListScope): Offered {
  // An item has one category, or none: either leaves nothing to choose of the other.
  const filed = scope.kind === 'category' || scope.kind === 'unsorted';
  return {
    pinned: scope.kind !== 'pinned',
    readStatus: readStatusOf(scope) === null,
    unsorted: !filed,
    category: !filed,
    type: scope.kind !== 'type',
    tags: true,
    exceptTag: scope.kind === 'tag' ? scope.id : null,
  };
}
