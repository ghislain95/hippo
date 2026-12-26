import type { components } from '@/api/schema.gen';
import { instagramKindOf, isYouTubeVideo } from '@/features/offline/normalizeUrl';

import { readPartsOf, reelSourcesOf } from './sources';
import { originTexts, originWithParts, sourceTexts } from './texts';

type Item = components['schemas']['Item'];

/**
 * What the AI read to write the fiche of an item, in words, after « Écrit par l'IA d'après »
 * (RG-145, RG-22, RG-23, fiche-redesign design D4); null without a fiche. Only what the copy holds
 * for certain: the capture note is sent as a hint (RG-03), nothing tells that it was used, so it is
 * not claimed. It says nothing of what the site accepts (RG-112, RG-125).
 */
export function originOf(item: Item): string | null {
  const { fiche, kind, url, extraction_mode } = item;
  if (fiche === undefined || fiche === null) {
    return null;
  }
  if (kind === 'note') {
    return originTexts.note;
  }
  if (kind === 'image' || url === null) {
    return originTexts.image;
  }
  const instagram = instagramKindOf(url);
  if (instagram !== null) {
    return instagramOrigin(item, originTexts[instagram]);
  }
  // Its description, when the server could read its page; else its title and its channel alone, which
  // the copy does not tell apart (design D4).
  if (isYouTubeVideo(url)) {
    return originTexts.video;
  }
  if (extraction_mode === 'fallback') {
    return isUnopenedRedditPost(item) ? originTexts.redditPost : originTexts.pagePreview;
  }
  return fiche.template === 'tech_article' ? originTexts.article : originTexts.page;
}

/**
 * Whether an item is a post of Reddit that Hippo named without opening it (RG-154): the server says so
 * by its site name (`RedditPost.Site`), for a link that only leads to one too. A post captured before
 * RG-154 has another one: its page was asked.
 */
export function isUnopenedRedditPost(item: Pick<Item, 'extraction_mode' | 'site_name'>): boolean {
  return item.extraction_mode === 'fallback' && (item.site_name ?? '').startsWith('Reddit · ');
}

function instagramOrigin(
  item: Item,
  texts: { whole: string; caption: string; preview: string },
): string {
  const sources = reelSourcesOf(item);
  if (sources === null) {
    // Never listened to nor looked at: all that is read of it is its caption (RG-104).
    return item.extraction_mode === 'full' ? texts.caption : texts.preview;
  }
  const parts = readPartsOf(sources);
  if (parts.length === 0) {
    return texts.preview;
  }
  return parts.length === 1 && parts[0] === sourceTexts.caption
    ? texts.caption
    : originWithParts(texts.whole, parts);
}
