import { isTag, normaliseTag } from '@/features/offline/tagName';

/** The tags of an item at most (RG-60). */
export const MAX_TAGS = 5;

/**
 * The tag a typed name adds (RG-58, RG-60): its normalised form, unless it is empty, still not a
 * tag, already chosen, or a sixth one; null then. Pure.
 */
export function tagToAdd(typed: string, chosen: readonly string[]): string | null {
  const name = normaliseTag(typed);
  if (name === '' || !isTag(name) || chosen.includes(name) || chosen.length >= MAX_TAGS) {
    return null;
  }
  return name;
}

/** Whether two lists of tags hold the same names, in any order (RG-60). */
export function sameTags(a: readonly string[], b: readonly string[]): boolean {
  const left = new Set(a);
  return left.size === new Set(b).size && b.every((name) => left.has(name));
}
