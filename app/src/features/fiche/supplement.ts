// What the fiche shows of its web supplement (RG-143, RG-145, web-supplement design D13): who wrote it
// and when, its sentences, and the pages each one cites. Pure.
import type { components } from '@/api/schema.gen';
import { webSupplementOf } from '@/features/offline/webSupplement';
import { isOpenable } from '@/ui/links';

import { pageLabel, pagesLead, pageText, webOriginText } from './texts';

type Item = components['schemas']['Item'];
type WebSentence = components['schemas']['WebSentence'];
type WebSource = components['schemas']['WebSource'];

export type CitedPage = {
  /** Its address; null when it is not one to open. */
  url: string | null;
  /** The name of its site. */
  text: string;
  /** What VoiceOver reads of it: where it leads. */
  label: string;
};

export type FoundSentence = {
  text: string;
  /** « Source : » or « Sources : », before the first page. */
  lead: string;
  pages: CitedPage[];
};

export type Supplement = { origin: string; sentences: FoundSentence[] };

/**
 * The supplement the fiche of an item shows, in the order of the server; null without one, without a
 * fiche to complete, or once it was `removed`, by the id of its item, which the copy may still hold.
 */
export function supplementOf(
  item: Pick<Item, 'id' | 'fiche' | 'web_supplement'>,
  removed: readonly string[],
): Supplement | null {
  const supplement = webSupplementOf(item);
  if (!item.fiche || supplement === null || supplement.sentences.length === 0) {
    return null;
  }
  if (removed.includes(item.id)) {
    return null;
  }
  return {
    origin: webOriginText(supplement.searched_at),
    sentences: foundSentencesOf(supplement.sentences),
  };
}

/** The sentences found on the web, by Hippo itself or for a request of the note (RG-158). */
export function foundSentencesOf(sentences: readonly WebSentence[]): FoundSentence[] {
  return sentences.map(({ text, sources }) => ({
    text,
    lead: pagesLead(sources.length),
    pages: pagesOf(sources),
  }));
}

/** Two pages of the same site have the same name: each gets its rank. */
function pagesOf(sources: readonly WebSource[]): CitedPage[] {
  return sources.map((source, index) => {
    const { site, url } = source;
    const same = sources.filter((other) => other.site === site).length;
    const rank =
      same === 1
        ? null
        : {
            page: sources.slice(0, index + 1).filter((other) => other.site === site).length,
            of: same,
          };
    const opens = isOpenable(url);
    return {
      url: opens ? url : null,
      text: pageText({ site, rank }),
      label: pageLabel({ site, rank }, opens),
    };
  });
}
