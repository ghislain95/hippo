// What the field of « Ranger » finds in each kind, and what its return key chooses (filing-sheet design
// D4, D5). Pure.
import type { components } from '@/api/schema.gen';
import {
  flattenTree,
  type CategoryNode,
  type CategoryRowOfTree,
} from '@/features/offline/categoryTree';
import { normaliseTag } from '@/features/offline/tagName';

import { found, isSameName } from '../fileSearch';
import { tagToAdd } from '../tagChoice';

type ContentType = components['schemas']['ContentType'];
type Tag = components['schemas']['Tag'];

type Library = {
  tree: readonly CategoryNode[];
  types: readonly ContentType[];
  tags: readonly Tag[];
};

export type Search = {
  /** Null with nothing typed: the tree is shown. */
  categories: CategoryRowOfTree[] | null;
  types: ContentType[];
  /** Those that exist and are not chosen. */
  tags: Tag[];
  /** The tag the text adds, normalised; null when it adds none. */
  tagAdded: string | null;
  /** The same, when no tag has this name yet. */
  tagCreated: string | null;
  /** No tag has what is typed, chosen ones included. */
  hasNoTag: boolean;
  /**
   * What has the very name typed. Two categories of the same name are none: the return key does not say
   * which one is meant, and where each is does.
   */
  same: { category: number | null; type: string | null };
};

/** Searches a library for what is typed; `chosen` are the tags of the draft. */
export function searchFor(
  typed: string,
  { tree, types, tags }: Library,
  chosen: readonly string[],
): Search {
  const isTyped = typed.trim() !== '';
  const rows = isTyped ? found(typed, flattenTree(tree), ({ category }) => category.name) : null;
  const foundTypes = found(typed, types, ({ name }) => name);
  const tagName = normaliseTag(typed);
  const foundTags = found(
    tagName,
    tags.filter(({ name }) => !chosen.includes(name)),
    ({ name }) => name,
  );
  const tagAdded = tagToAdd(typed, chosen);
  const sameRows = rows?.filter(({ category }) => isSameName(typed, category.name)) ?? [];
  const sameType = isTyped ? foundTypes.find(({ name }) => isSameName(typed, name)) : undefined;
  return {
    categories: rows,
    types: foundTypes,
    tags: foundTags,
    tagAdded,
    tagCreated: tags.some(({ name }) => name === tagAdded) ? null : tagAdded,
    hasNoTag: isTyped && foundTags.length === 0 && !chosen.includes(tagName),
    same: {
      category: sameRows.length === 1 ? sameRows[0]!.category.id : null,
      type: sameType?.key ?? null,
    },
  };
}
