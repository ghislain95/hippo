import type { components } from '@/api/schema.gen';
import type { CategoryNode, CategoryRowOfTree } from '@/features/offline/categoryTree';

import { findInTree, placeChoices } from './categoryChanges';

type Category = components['schemas']['Category'];
type ContentType = components['schemas']['ContentType'];
type Tag = components['schemas']['Tag'];

/**
 * Where a category can be merged (explore design D11, RG-51): the tree in its order, proposals
 * included, without the source nor those below it, which are the places it can move to as well.
 */
export function categoryMergeTargets(source: Category, tree: CategoryNode[]): CategoryRowOfTree[] {
  return placeChoices(source.id, tree);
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
  return (findInTree(tree, category.id)?.category.subcategories.length ?? 0) > 0;
}

const WORD = /[\p{L}\p{N}]+/gu;

/** The words of a text, case and accents ignored, as the copy's search folds them. */
function foldedWords(text: string): string[] {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(WORD) ?? [];
}

/**
 * The tags whose name holds every word searched, each from the start of one of its words (« kube »
 * finds `kubernetes`, « boot » `spring-boot`), case and accents ignored; all of them for a blank
 * search. Their order is kept.
 */
export function searchTags(tags: Tag[], query: string): Tag[] {
  const searched = foldedWords(query);
  return tags.filter((tag) => {
    const words = foldedWords(tag.name);
    return searched.every((word) => words.some((candidate) => candidate.startsWith(word)));
  });
}
