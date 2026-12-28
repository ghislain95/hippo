// The texts of the review screen, and what the scene of Aujourd'hui says of a review that waits
// (review design D5, D6, D11). Pure.
import { alsoInLabel } from '@/features/classification/filingTexts';
import { oneLine } from '@/features/classification/names';
import { alertOf, type AlertText, type WriteOutcome } from '@/features/classification/problems';
import { categoryPath, metaParts, NO_BREAK_SPACE, standingOf } from '@/features/library/itemText';
import type { ReviewCounts, ReviewEntry } from '@/features/offline/queries';
import { formatReviewDate } from '@/ui/dates';
import type { Outline } from '@/features/fiche/templates/outline';
import type { IconName } from '@/ui/Icon';
import { itemCount } from '@/ui/itemCount';
import { NEXT_CARD } from '@/ui/deckTexts';
import { stateIcons } from '@/ui/stateIcons';

import type { ReviewRead } from './useReview';

/** The title of the screen, and what the scene of Aujourd'hui calls it. */
export const REVIEW_TITLE = 'Revue de la nuit';

/** « 1 élément rangé », « 6 éléments rangés ». */
export function filedCount(count: number): string {
  return `${itemCount(count)} ${count < 2 ? 'rangé' : 'rangés'}`;
}

/** « 1 catégorie proposée », « 2 types proposés », « 1 catégorie et 2 types proposés »; none without any. */
export function proposalCount({
  categories,
  types,
}: Pick<ReviewCounts, 'categories' | 'types'>): string | null {
  const categoryWord = categories < 2 ? 'catégorie' : 'catégories';
  const typeWord = types < 2 ? 'type' : 'types';
  if (categories > 0 && types > 0) {
    // The pair takes the masculine plural.
    return `${categories} ${categoryWord} et ${types} ${typeWord} proposés`;
  }
  if (categories > 0) {
    return `${categories} ${categoryWord} ${categories < 2 ? 'proposée' : 'proposées'}`;
  }
  if (types > 0) {
    return `${types} ${typeWord} ${types < 2 ? 'proposé' : 'proposés'}`;
  }
  return null;
}

/**
 * Under the title of the screen: « 6 éléments rangés depuis ta revue de vendredi, 08:12 », or « Ta
 * première revue : 3 éléments rangés » before any review; none without an item.
 */
export function reviewSubtitle(
  count: number,
  lastReviewAt: string | null,
  now: number,
): string | null {
  if (count === 0) {
    return null;
  }
  if (lastReviewAt === null) {
    return `Ta première revue : ${filedCount(count)}`;
  }
  const ms = Date.parse(lastReviewAt);
  return Number.isNaN(ms)
    ? `${filedCount(count)} depuis ta dernière revue`
    : `${filedCount(count)} depuis ta revue ${formatReviewDate(ms, now)}`;
}

/**
 * The line of a proposed category: the path of the one it is under and its count, « Sous Tech ›
 * Infra & DevOps · 3 éléments », or its count alone.
 */
export function categoryLine(count: number, parentPath: string | null): string {
  return parentPath === null
    ? itemCount(count)
    : `Sous ${oneLine(parentPath)} · ${itemCount(count)}`;
}

/** The line of a proposed type: its count alone, an item given it by hand keeping its fiche (RG-60). */
export function typeLine(count: number): string {
  return itemCount(count);
}

/** The AI's reason, quoted; none when it gave none. */
export function reasonText(reason: string | null): string | null {
  const text = reason?.trim() ?? '';
  return text === '' ? null : `«${NO_BREAK_SPACE}${text}${NO_BREAK_SPACE}»`;
}

/** The kicker of a proposal. */
export function proposalKicker(kind: 'category' | 'type'): string {
  return kind === 'category' ? 'Catégorie proposée' : 'Type proposé';
}

/** An item of the review as VoiceOver reads it: everything its row shows. */
export function reviewRowLabel(entry: ReviewEntry): string {
  const { summary } = entry;
  const standing = standingOf(summary);
  const meta = metaParts({ ...summary, reading_minutes: null }, entry.contentTypeName);
  return [
    summary.title,
    categoryPath(entry.category) ?? (standing.unsorted && 'À trier'),
    entry.category !== null && entry.categoryProposed && 'proposée',
    alsoInLabel(entry.otherCategories),
    ...meta,
    entry.contentTypeName !== null && entry.typeProposed && 'proposé',
    standing.pending && 'en attente',
    standing.failed && 'échec',
    summary.is_private && 'privé',
    ...entry.tags.map((tag) => tag.name),
  ]
    .filter(Boolean)
    .join(', ');
}

/** « Lire la fiche entière · 5 sections »; no number when there is none, or when it is not known. */
export function readWholeText(sections: number): string {
  return sections === 0
    ? READ_WHOLE
    : `${READ_WHOLE} · ${sections}${NO_BREAK_SPACE}${sections < 2 ? 'section' : 'sections'}`;
}

const READ_WHOLE = 'Lire la fiche entière';

/**
 * The card of an item as VoiceOver reads it: what its row says, that it was put off (`marked`), then the
 * essential, whole.
 */
export function reviewCardLabel(
  entry: ReviewEntry,
  { essential, sections }: Outline,
  marked: boolean,
): string {
  return [
    [
      reviewRowLabel(entry),
      entry.summary.content_ok === false && 'contenu partiel',
      marked && deckTexts.marked.toLowerCase(),
    ]
      .filter(Boolean)
      .join(', '),
    // The points between the parts are written here.
    essential?.replace(/\.$/, ''),
    readWholeText(sections.length).split(' · ').join(', '),
  ]
    .filter(Boolean)
    .join('. ');
}

/** The gestures of the cards (RG-148). */
export const deckTexts = {
  back: 'Précédente',
  all: 'Liste',
  cards: 'Cartes',
  correct: 'Corriger',
  pass: 'Bien rangé',
  later: 'Plus tard',
  next: NEXT_CARD,
  /** The last page, after every card. */
  end: 'Tout est vu',
  finish: 'Terminer la revue',
  /** On the card of an item put off, once it came back. */
  marked: 'Remise à plus tard',
} as const;

/** The last page when cards were laid aside (review-later design D7). */
export const waitingTexts = {
  keep: 'Garder pour demain',
  finish: 'Terminer quand même',
} as const;

/** « Une fiche t'attend », « 2 fiches t'attendent ». */
export const waitingTitle = (count: number): string =>
  count === 1 ? "Une fiche t'attend" : `${count} fiches t'attendent`;

/** What becomes of them. */
export const waitingHelp = (count: number): string =>
  count === 1
    ? 'Elle reste dans la revue. Demain, tu la retrouves avec celles de la nuit.'
    : 'Elles restent dans la revue. Demain, tu les retrouves avec celles de la nuit.';

/** What the message of a gesture says (review-later design D8). */
export const doneTexts = {
  later: 'Remise en bas de la pile.',
  aside: "Mise de côté jusqu'à la fin.",
  asked: 'Analyse cette nuit. Elle reviendra demain.',
} as const;

/** « 2 propositions non traitées reviendront à la prochaine revue. » (RG-73); null without any. */
export function untreatedText(count: number): string | null {
  if (count === 0) {
    return null;
  }
  return count === 1
    ? '1 proposition non traitée reviendra à la prochaine revue.'
    : `${count} propositions non traitées reviendront à la prochaine revue.`;
}

/** The gestures of an item of the review, by its context menu and VoiceOver (review-correct D2). */
export const OPEN_ITEM = 'Ouvrir';
export const CORRECT_ITEM = 'Corriger…';

/** Below the items of the list and on the last page, above « Terminer la revue » (mockup R2). */
export const DONE_HELP = 'Tout est juste par défaut : corrige seulement ce qui est faux.';

/** In place of the items when none was filed since the last review (T3). */
export const NOTHING_SINCE_LAST = 'Aucun élément rangé depuis ta dernière revue.';

/** The same before any review. */
export const NOTHING_YET = "Aucun élément rangé pour l'instant.";

export type ReadState = { icon: IconName; title: string; text: string };

/** What the screen says when it cannot show a review (review design D12); null once it can. */
export function readStateOf(read: ReviewRead): ReadState | null {
  switch (read.kind) {
    case 'done':
      return null;
    case 'noAnswer':
      return {
        icon: stateIcons.noAnswer,
        title: 'Pas de réseau',
        text: 'La revue se fait avec le serveur. Tes éléments restent lisibles dans la Bibliothèque.',
      };
    case 'tokenRefused':
      return {
        icon: stateIcons.tokenRefused,
        title: 'Accès refusé',
        text: "Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli.",
      };
    case 'failed':
      return {
        icon: stateIcons.failed,
        title: 'Revue indisponible',
        text: `Le serveur a répondu HTTP ${read.status}.`,
      };
  }
}

/**
 * What a completion says by an alert (review design D11): none once done, nor without answer
 * (the retry dialog says it); a 404 is a refusal like any other, the review not being a category.
 */
export function completionAlertOf(outcome: WriteOutcome<unknown>): AlertText | null {
  switch (outcome.kind) {
    case 'done':
    case 'busy':
    case 'noAnswer':
      return null;
    case 'tokenRefused':
    case 'refused':
      return alertOf(outcome, 'category');
    case 'gone':
      return alertOf({ kind: 'refused', status: 404, type: null, detail: null }, 'category');
    case 'nameTaken':
      return alertOf({ kind: 'refused', status: 409, type: null, detail: null }, 'category');
  }
}

/** The card of a proposal whose name is changed on it (news-screens design D6). */
export const proposalTexts = {
  name: { category: 'Nom de la catégorie', type: 'Nom du type' },
  cancel: 'Annuler',
  accept: 'Accepter',
  acceptName: 'Accepter ce nom',
} as const;

/** « et 4 autres », after the titles shown of a proposal's items; null when they are all there. */
export const otherItems = (count: number, shown: number): string | null =>
  count <= shown ? null : `et ${count - shown} ${count - shown < 2 ? 'autre' : 'autres'}`;
