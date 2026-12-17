// Which article of an event is proposed to keep, and what the event says once one is (news-keep
// design D5, D6, RG-125). Pure.
import type { KeptPage } from '@/features/offline/kept';
import { isOpenable } from '@/ui/links';

import { articlesOf, type EditionArticle, type EditionStory, type NamedArticle } from './stories';
import { analysingText, keepTexts, nightText, withoutFicheText } from './texts';

/**
 * Whether the AI may read an article; null when the server does not tell: older than the app, it
 * would refuse to keep one too. The type of the contract says a boolean.
 */
export function acceptsAi({ link_only }: EditionArticle): boolean | null {
  return link_only === true ? false : link_only === false ? true : null;
}

/** The articles that can be kept; none from a server that does not tell who refuses the AI. */
export function keepableArticles(story: EditionStory): NamedArticle[] {
  return articlesOf(story).filter(
    ({ article }) => acceptsAi(article) !== null && isOpenable(article.url),
  );
}

/**
 * The article proposed: of those that accept the AI, the one the most sentences name, the first
 * between equals; all refusing, the first of the event.
 */
export function proposedArticle(story: EditionStory): NamedArticle | null {
  const articles = keepableArticles(story);
  const citations = ({ article }: NamedArticle) =>
    story.sentences.filter(({ sources }) => sources.includes(story.articles.indexOf(article) + 1))
      .length;
  let proposed: NamedArticle | null = null;
  for (const named of articles.filter(({ article }) => acceptsAi(article))) {
    if (proposed === null || citations(named) > citations(proposed)) {
      proposed = named;
    }
  }
  return proposed ?? articles[0] ?? null;
}

/** The article of an event that is in the library, or about to be. */
export type Kept = { named: NamedArticle; page: KeptPage };

/**
 * The one an event tells: an item kept from an edition, then a capture this iPhone has yet to send,
 * which only its event tells, then any other item; the first of the event between equals. A capture
 * beside its own item, its answer lost, is told by the item.
 */
export function keptOf(
  story: EditionStory,
  pages: ReadonlyMap<string, KeptPage> | null,
): Kept | null {
  const known = articlesOf(story).flatMap((named): Kept[] => {
    const page = pages?.get(named.article.url);
    return page === undefined ? [] : [{ named, page }];
  });
  return (
    known.find(({ page }) => page.item?.fromEdition) ??
    known.find(({ page }) => page.item === null) ??
    known[0] ??
    null
  );
}

export type KeptView = {
  title: string;
  detail: string | null;
  /** The item « Ouvrir » opens; null while it is not in the copy. */
  itemId: string | null;
  canUndo: boolean;
};

/** Whether an event's page was kept from an edition, rather than captured otherwise. */
export const isKeptHere = ({ page: { item } }: Kept) => item === null || item.fromEdition;

/** Under the title of an event, folded too: « Gardée » or « Dans ta bibliothèque ». */
export const foldedText = (kept: Kept) =>
  isKeptHere(kept) ? keepTexts.kept : keepTexts.foldedOther;

/** What an unfolded event says of the article kept, and what it offers. */
export function keptView(kept: Kept, { offline }: { offline: boolean }): KeptView {
  const { item, capture } = kept.page;
  if (!isKeptHere(kept)) {
    return {
      title: keepTexts.other,
      detail: null,
      itemId: item?.itemId ?? null,
      canUndo: false,
    };
  }
  return {
    title: keepTexts.kept,
    detail: detailOf(kept, offline),
    itemId: item?.itemId ?? null,
    canUndo:
      item === null
        ? capture?.state === 'waiting'
        : // Deleting on the server needs the network (RG-102).
          item.undoable && !offline && capture?.state !== 'sending',
  };
}

function detailOf(
  { named: { article, name }, page: { item, capture } }: Kept,
  offline: boolean,
): string {
  if (capture !== null && item === null && capture.state !== 'accepted') {
    if (offline) {
      return keepTexts.waiting;
    }
    // Tried, and left without a useful answer (no network since the last sync, `401`, `5xx`).
    if (capture.state === 'waiting' && capture.attempted) {
      return keepTexts.notSent;
    }
  }
  if (item?.linkOnly) {
    return withoutFicheText(name);
  }
  if (item?.hasFiche) {
    return keepTexts.ficheReady;
  }
  if (item?.failed) {
    return keepTexts.failed;
  }
  if (item?.isPrivate) {
    return keepTexts.private;
  }
  if (item?.submitted) {
    return analysingText(name);
  }
  // The mark of the morning is obeyed by the server, which has not read the page yet.
  return acceptsAi(article) === false ? withoutFicheText(name) : nightText(name);
}
