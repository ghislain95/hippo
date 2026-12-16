import { placeLabel } from '@/features/classification/names';
import { flattenTree, type CategoryRowOfTree } from '@/features/offline/categoryTree';
import { listCategories, listContentTypes, listTags } from '@/features/offline/queries';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';

import type { FilterKind } from './filterKind';
import type { LibraryFilterState } from './filters';
import { useLibraryFilters } from './LibraryFilters';

/** One choice of a sheet. */
export type FilterChoice = {
  key: string;
  name: string;
  count: number;
  /** The icon of a category, with its colour. */
  drawn?: { icon: string; colour: string };
  /** How many categories are above a category. */
  depth?: number;
  /** Where a subcategory is. */
  place?: string | null;
  selected: (filters: LibraryFilterState) => boolean;
  /** The filters once it is pressed: chosen, or no longer. */
  toggled: (filters: LibraryFilterState) => Partial<LibraryFilterState>;
};

function categoryChoice({ category, parents, depth }: CategoryRowOfTree): FilterChoice {
  const { id, name } = category;
  const selected = (filters: LibraryFilterState) => filters.category?.id === id;
  return {
    key: `category-${id}`,
    name,
    count: category.item_count,
    drawn: { icon: category.display_icon, colour: category.display_color },
    depth,
    place: placeLabel(parents),
    selected,
    toggled: (filters) => ({ category: selected(filters) ? null : { id, name } }),
  };
}

/**
 * The choices of a sheet with their counts, the proposed ones included (RG-51, RG-57, RG-58,
 * RG-73): the categories as a tree, the types or the tags. Read again when the copy changes.
 */
export function useFilterChoices(kind: FilterKind): CopyQuery<FilterChoice[]> {
  return useCopyQuery(['choices', kind], async (db): Promise<FilterChoice[]> => {
    switch (kind) {
      case 'category':
        return flattenTree(await listCategories(db)).map(categoryChoice);
      case 'type':
        return (await listContentTypes(db)).map(({ key: id, name, item_count: count }) => {
          const selected = (filters: LibraryFilterState) => filters.type?.id === id;
          return {
            key: `type-${id}`,
            name,
            count,
            selected,
            toggled: (filters) => ({ type: selected(filters) ? null : { id, name } }),
          };
        });
      case 'tags':
        return (await listTags(db)).map(({ id, name, item_count: count }) => {
          const selected = (filters: LibraryFilterState) =>
            filters.tags.some((tag) => tag.id === id);
          return {
            key: `tag-${id}`,
            name,
            count,
            selected,
            toggled: (filters) => ({
              tags: selected(filters)
                ? filters.tags.filter((tag) => tag.id !== id)
                : [...filters.tags, { id, name }],
            }),
          };
        });
    }
  });
}

/** Clears the filter of a sheet. */
export function useClearFilter(kind: FilterKind): () => void {
  const { change } = useLibraryFilters();
  return () => {
    switch (kind) {
      case 'category':
        return change({ category: null });
      case 'type':
        return change({ type: null });
      case 'tags':
        return change({ tags: [] });
    }
  };
}
