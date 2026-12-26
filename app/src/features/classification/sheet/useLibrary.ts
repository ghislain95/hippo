import { useState } from 'react';

import type { components } from '@/api/schema.gen';

import {
  stillAwaited,
  stillAwaitedTypes,
  withCreated,
  withCreatedType,
  type Created,
  type Library,
} from '../creation';

type Category = components['schemas']['Category'];
type ContentType = components['schemas']['ContentType'];

const NOTHING: Created = { categories: [], types: [] };
const EMPTY: Library = { tree: [], types: [] };

/**
 * The categories and the types of the copy, with those the sheet has just created (filing-sheet design
 * D5): a sync brings them a moment later, and the draft needs them at once. Each is forgotten once the
 * copy has held it, so that its deletion elsewhere is followed.
 */
export function useLibrary(copy: Library = EMPTY) {
  const [created, setCreated] = useState(NOTHING);
  const [awaited, setAwaited] = useState(NOTHING);
  const categories = stillAwaited(awaited.categories, copy.tree);
  const types = stillAwaitedTypes(awaited.types, copy.types);
  if (categories.length < awaited.categories.length || types.length < awaited.types.length) {
    setAwaited({ categories, types });
  }

  const add = (one: Partial<Created>) => {
    const added = (now: Created): Created => ({
      categories: [...now.categories, ...(one.categories ?? [])],
      types: [...now.types, ...(one.types ?? [])],
    });
    setCreated(added);
    setAwaited(added);
  };

  return {
    tree: categories.reduce(withCreated, copy.tree),
    types: types.reduce(withCreatedType, copy.types),
    /** All that the sheet created, held by the copy since or not. */
    created,
    addCategory: (category: Category) => add({ categories: [category] }),
    addType: (type: ContentType) => add({ types: [type] }),
  };
}
