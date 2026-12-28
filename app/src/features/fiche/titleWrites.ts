import type { components } from '@/api/schema.gen';
import { cleanTitle } from '@/features/offline/titleText';

type Item = components['schemas']['Item'];

/** The title Hippo gave, while the user has their own; null too from a server that says nothing of it. */
export function hippoTitleOf(item: Pick<Item, 'given_title'>): string | null {
  return (item.given_title as string | null | undefined) ?? null;
}

/**
 * What to write for these words (RG-163): null puts back the title of Hippo, whose words they are;
 * undefined, nothing: the item has them already. Compared word for word, as the server does.
 */
export function titleWriteOf(
  words: string,
  item: Pick<Item, 'title' | 'given_title'>,
): string | null | undefined {
  const wanted = cleanTitle(words);
  if (wanted === cleanTitle(item.title)) {
    return undefined;
  }
  const given = hippoTitleOf(item);
  return given !== null && wanted === cleanTitle(given) ? null : wanted;
}
