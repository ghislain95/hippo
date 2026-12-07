import type { components } from '@/api/schema.gen';
import type { CategoryNode } from '@/features/offline/queries';

type Category = components['schemas']['Category'];
type ContentType = components['schemas']['ContentType'];
type Tag = components['schemas']['Tag'];

export type CategoryTarget = {
  category: Category;
  /** Its root, for a subcategory listed under it. */
  root: Category | null;
};

function subcategoriesOf(category: Category, tree: CategoryNode[]): Category[] {
  return tree.find((node) => node.id === category.id)?.subcategories ?? [];
}

/**
 * Where a category can be merged (explore design D11, RG-51): the tree in its order, without the
 * source and its own subcategories, and without any subcategory when the source has some; proposals
 * included.
 */
export function categoryMergeTargets(source: Category, tree: CategoryNode[]): CategoryTarget[] {
  const sourceHasSubcategories = subcategoriesOf(source, tree).length > 0;
  return (
    tree
      // A subcategory listed among the roots, its root being absent, is still a subcategory.
      .filter(
        (root) => root.id !== source.id && !(sourceHasSubcategories && root.parent_id !== null),
      )
      .flatMap((root) => [
        { category: root, root: null },
        ...(sourceHasSubcategories
          ? []
          : root.subcategories
              .filter((sub) => sub.id !== source.id)
              .map((sub) => ({ category: sub, root }))),
      ])
  );
}

/** Where a content type can be merged: every other type, active or proposed (contract). */
export function typeMergeTargets(source: ContentType, types: ContentType[]): ContentType[] {
  return types.filter((type) => type.key !== source.key);
}

/** Where a tag can be merged: every other tag of the copy, those carried by no item included. */
export function tagMergeTargets(source: Tag, tags: Tag[]): Tag[] {
  return tags.filter((tag) => tag.id !== source.id);
}

/** Whether a category has subcategories in the copy. */
export function hasSubcategories(category: Category, tree: CategoryNode[]): boolean {
  return subcategoriesOf(category, tree).length > 0;
}

const WORD = /[\p{L}\p{N}]+/gu;

/** The words of a text, case and accents ignored, as the copy's search folds them. */
function foldedWords(text: string): string[] {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(WORD) ?? [];
}

/**
 * The tags whose name holds every word searched, each from the start of one of its words (« kube »
 * finds `kubernetes`, « boot » `spring-boot`), case and accents ignored; all of them for a blank
 * search. Their order is kept.
 */
export function searchTags(tags: Tag[], query: string): Tag[] {
  const searched = foldedWords(query);
  return tags.filter((tag) => {
    const words = foldedWords(tag.name);
    return searched.every((word) => words.some((candidate) => candidate.startsWith(word)));
  });
}
