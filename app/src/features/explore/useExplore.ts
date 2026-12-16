import type { components } from '@/api/schema.gen';
import type { CategoryNode } from '@/features/offline/categoryTree';
import { listCategories, listContentTypes, listTags } from '@/features/offline/queries';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';

export type Explore = {
  /** The tree: roots by name, each with those under it by name, at every level. */
  categories: CategoryNode[];
  types: components['schemas']['ContentType'][];
  /** Every tag of the copy, those carried by no item included (merge targets). */
  tags: components['schemas']['Tag'][];
};

/** What Explorer shows, read together from the copy (explore design D2). */
export function useExplore(): CopyQuery<Explore> {
  return useCopyQuery(['explore'], async (db) => ({
    categories: await listCategories(db),
    types: await listContentTypes(db),
    tags: await listTags(db),
  }));
}
