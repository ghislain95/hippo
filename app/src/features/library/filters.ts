import type { components } from '@/api/schema.gen';
import { isBlank } from '@/features/offline/searchQuery';

type ReadStatus = components['schemas']['ReadStatus'];

/**
 * A choice kept with its name, so that it stays readable and removable when what it names is
 * no longer in the copy (library design D2).
 */
export type Choice<Id> = { id: Id; name: string };

/** The search and the filters of a list of the library (RG-96). */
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

/** The reading statuses as a filter names them, in order. */
export const READ_STATUSES: { status: ReadStatus; label: string }[] = [
  { status: 'to_read', label: 'À lire' },
  { status: 'in_progress', label: 'En cours' },
  { status: 'read', label: 'Lu' },
];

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
