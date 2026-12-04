import type { components } from '@/api/schema.gen';
import type { ItemFilters } from '@/features/offline/queries';
import { isBlank } from '@/features/offline/searchQuery';

type ReadStatus = components['schemas']['ReadStatus'];

/**
 * A choice kept with its name, so that its chip stays readable and removable when what it names is
 * no longer in the copy (library design D2).
 */
export type Choice<Id> = { id: Id; name: string };

/** The search and the filters of the library (RG-96). */
export type LibraryFilterState = {
  q: string;
  pinned: boolean;
  unsorted: boolean;
  readStatus: ReadStatus | null;
  type: Choice<string> | null;
  category: Choice<number> | null;
  tags: Choice<number>[];
};

export const NO_FILTER: LibraryFilterState = {
  q: '',
  pinned: false,
  unsorted: false,
  readStatus: null,
  type: null,
  category: null,
  tags: [],
};

export function hasSearch(filters: LibraryFilterState): boolean {
  return !isBlank(filters.q);
}

export function hasFilter(filters: LibraryFilterState): boolean {
  return (
    filters.pinned ||
    filters.unsorted ||
    filters.readStatus !== null ||
    filters.type !== null ||
    filters.category !== null ||
    filters.tags.length > 0
  );
}

/** What the copy is asked for. */
export function itemFiltersOf(filters: LibraryFilterState): ItemFilters {
  return {
    q: hasSearch(filters) ? filters.q : undefined,
    pinned: filters.pinned,
    unsorted: filters.unsorted,
    readStatus: filters.readStatus ?? undefined,
    type: filters.type?.id,
    categoryId: filters.category?.id,
    tagIds: filters.tags.map((tag) => tag.id),
  };
}
