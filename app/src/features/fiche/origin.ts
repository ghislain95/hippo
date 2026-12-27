import type { components } from '@/api/schema.gen';
import { instagramKindOf, isYouTubeVideo } from '@/features/offline/normalizeUrl';

import { readPartsOf, reelSourcesOf } from './sources';
import { isShown, originTexts, originWithParts, sourceTexts, type Keeper } from './texts';

type Item = components['schemas']['Item'];

/**
 * What the AI read to write the fiche of an item, in words, after « Écrit par l'IA d'après »
 * (RG-145, RG-22, RG-23, fiche-redesign design D4); null without a fiche. Only what the copy holds
 * for certain: the capture note is no source of the fiche; what it adds and what it left out are said
 * apart (RG-155). It says nothing of what the site accepts (RG-112, RG-125).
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
  const reddit = redditSourceOf(item);
  if (reddit !== null) {
    return originTexts.reddit[reddit];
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
    return originTexts.pagePreview;
  }
  return fiche.template === 'tech_article' ? originTexts.article : originTexts.page;
}

/**
 * What the fiche of a post of Reddit was written from (RG-154); null for any other item. Its share
 * preview, the only image a link can hold, when it came before the analysis: the status does not tell
 * it, for a post made private is `analyzed` again without having been read. Else its address, when
 * Hippo never opened it: the server says so by its site name (`RedditPost.Site`), for a link that only
 * leads to a post too. A post captured before RG-154 has another one: its page was asked.
 */
export function redditSourceOf(
  item: Pick<Item, 'kind' | 'extraction_mode' | 'site_name' | 'analyzed_at' | 'assets'>,
): 'address' | 'preview' | null {
  const [preview] = item.kind === 'link' ? item.assets : [];
  // As instants: the server leaves out the zeros that end a date.
  if (preview && Date.parse(preview.created_at) < Date.parse(item.analyzed_at ?? '')) {
    return 'preview';
  }
  const neverOpened =
    item.extraction_mode === 'fallback' && (item.site_name ?? '').startsWith('Reddit · ');
  return neverOpened ? 'address' : null;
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

/**
 * Where what the capture note left out of the fiche still is (RG-155, capture-note design D9): the
 * transcript when the copy holds one that the fiche was written from, the image, else the original.
 */
export function keeperOf(item: Item): Keeper {
  const sources = reelSourcesOf(item);
  if (sources?.in_fiche && isShown(sources.transcript)) {
    return 'transcript';
  }
  return item.kind === 'image' ? 'image' : 'original';
}
