import type { components } from '@/api/schema.gen';
import { askedSentencesOf } from '@/features/offline/noteRequests';
import { shownText } from '@/features/offline/passages';

type Item = components['schemas']['Item'];
type WebSupplement = components['schemas']['WebSupplement'];

/**
 * What was found on the web about an item (RG-143): nothing on one an older server answered, or an
 * older app copied, without the member.
 */
export function webSupplementOf(item: {
  web_supplement?: WebSupplement | null;
}): WebSupplement | null {
  return item.web_supplement ?? null;
}

/**
 * What the index holds of an item in the column of its fiche (RG-95, web-supplement design D11): the
 * text of the fiche its user reads (`shownText`), then the sentences found on the web, those its note
 * asked for included (RG-158), as the server does. Neither the name of a site nor an address:
 * `github.com` would find half the library. Nor what a comparison says: the fiches compared are found by
 * their own words.
 */
export function indexedFiche(
  item: Pick<Item, 'fiche' | 'analyzed_at' | 'passages' | 'web_supplement' | 'requests'>,
): string {
  const sentences = webSupplementOf(item)?.sentences.map(({ text }) => text) ?? [];
  const fiche = shownText(item);
  return [...(fiche === '' ? [] : [fiche]), ...sentences, ...askedSentencesOf(item)].join('\n');
}
