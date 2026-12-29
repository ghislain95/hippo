// The « Sommaire » of a fiche (RG-149, fiche-redesign design D1, D5): what it lists, where a part is
// gone to, and which one the reader is at. Pure.
import type { components } from '@/api/schema.gen';
import { shownFiche } from '@/features/offline/passages';

import type { Place } from './Anchor';
import { outlineOf, type OutlineEntry } from './templates/outline';
import { templateFor } from './templates/templateFor';
import {
  annotationTexts,
  placeText,
  contentsTexts,
  isShown,
  noteTexts,
  comparisonTexts,
  relatedTexts,
  searchTexts,
  webTexts,
} from './texts';

type Item = components['schemas']['Item'];

/** From how many titled sections a fiche has a « Sommaire »: with fewer, the eye finds them alone. */
export const MIN_SECTIONS = 3;

/** The key of « Début de la fiche ». */
export const TOP = 'top';
/** The key of « Revenir à N % ». */
export const BACK = 'back';
/** The key of « Cherché à ta demande ». */
export const SEARCH = 'search';
/** The key of « Comparé à ta demande ». */
export const COMPARISON = 'comparison';
/** The key of « Trouvé sur le web ». */
export const WEB = 'web';
/** The key of « Dans tes autres fiches ». */
export const RELATED = 'related';

type Noted = Pick<Item, 'kind' | 'annotations' | 'user_note'>;
/** What the fiche shows below it that its item alone does not tell: a removal hides it first. */
export type Added = {
  /** What the note asked to search, answered or not. */
  search: boolean;
  /** What it asked to compare. */
  comparison: boolean;
  /** What was found on the web. */
  web: boolean;
  /** A link to another fiche. */
  linked: boolean;
};
type Below = { item: Noted; added: Added };

/**
 * The titled parts below the template, in the order of the screen, each with its title when it is there.
 * A new titled block adds its line here, and an `Anchor` around it under the same key.
 */
const BELOW: readonly { key: string; titleIn: (below: Below) => string | null }[] = [
  { key: SEARCH, titleIn: ({ added }) => (added.search ? searchTexts.heading : null) },
  { key: COMPARISON, titleIn: ({ added }) => (added.comparison ? comparisonTexts.heading : null) },
  { key: WEB, titleIn: ({ added }) => (added.web ? webTexts.heading : null) },
  { key: RELATED, titleIn: ({ added }) => (added.linked ? relatedTexts.heading : null) },
  {
    key: 'annotations',
    titleIn: ({ item: { annotations } }) => (isShown(annotations) ? annotationTexts.heading : null),
  },
  {
    key: 'note',
    titleIn: ({ item: { kind, user_note } }) => {
      if (!isShown(user_note)) {
        return null;
      }
      return kind === 'note' ? noteTexts.note : noteTexts.capture;
    },
  },
];

export type Contents = { sections: OutlineEntry[]; below: OutlineEntry[] };

/** The titled sections the fiche of an item shows, as its user changed it, then what is below it, in the screen's order. */
export function contentsOf(item: Item, added: Added): Contents {
  return {
    sections: outlineOf(templateFor(shownFiche(item).fiche)).sections,
    below: belowOf(item, added),
  };
}

/** What is present below the template, in the order of the screen. */
export function belowOf(item: Noted, added: Added): OutlineEntry[] {
  return BELOW.flatMap(({ key, titleIn }) => {
    const title = titleIn({ item, added });
    return title === null ? [] : [{ key, title }];
  });
}

/** How many sections the « Sommaire » of a fiche lists; null when it has none (RG-149). */
export function countOf(contents: Contents | null): number | null {
  const count = contents?.sections.length ?? 0;
  return count >= MIN_SECTIONS ? count : null;
}

/** What the reading bar says of the part reached. */
export type Reached = {
  /** Its place in the order of the screen, 0 for the start of the fiche. */
  rank: number;
  title: string;
  /** « Sommaire · 2 sur 5 » in a section, « Sommaire » before and after them. */
  place: string;
  /** What VoiceOver reads: « Pièges, 2 sur 5 » in a section, the title alone before and after them. */
  value: string;
};

/** The part of this key (`hereOf`); null, or one that is gone: the start of the fiche. */
export function reachedOf({ sections, below }: Contents, key: string | null): Reached {
  const index = [...sections, ...below].findIndex((part) => part.key === key);
  const part = sections[index] ?? below[index - sections.length];
  const title = part?.title ?? contentsTexts.top;
  const place = sections[index] === undefined ? [] : [placeText(index + 1, sections.length)];
  return {
    rank: index + 1,
    title,
    place: [contentsTexts.title, ...place].join(' · '),
    value: [title, ...place].join(', '),
  };
}

/** The scroll view of a fiche as it is laid out; null until it is. */
export type Frame = {
  /** `contentOffset.y`: minus `barHeight` at rest. */
  offsetY: number;
  /** What the native header covers. */
  barHeight: number;
  /** What iOS leaves free under the content: the home indicator. */
  insetBottom: number;
  height: number | null;
  /** The top of the template in the content. */
  templateY: number | null;
  contentHeight: number | null;
};

/** Where a part is in the content; null until it, and the template around it, are laid out. */
export function yOf(
  key: string,
  place: Place | null,
  { templateY }: Pick<Frame, 'templateY'>,
): number | null {
  if (place === null) {
    return null;
  }
  // Counted from the top of the content, not of the template.
  if (BELOW.some((part) => part.key === key)) {
    return place.y;
  }
  return templateY === null ? null : templateY + place.y;
}

/**
 * The scroll that puts what is at `y` under the native bar and `above` (a little air), never above the
 * top of the fiche nor past the end of its content. The end is ours to keep: with
 * `scrollToOverflowEnabled`, iOS scrolls as far as it is told.
 */
export function offsetOf(y: number, frame: Frame, above: number): number {
  const { barHeight, insetBottom, height, contentHeight } = frame;
  const end =
    height === null || contentHeight === null ? Infinity : contentHeight + insetBottom - height;
  return Math.max(Math.min(y - barHeight - above, end), -barHeight);
}

/** iOS stops a scroll on a pixel: a title a third of a point lower has reached the top. */
const ROUNDING = 1;

/** The last part, in the order of `keys`, whose title has reached the top; null before the first. */
export function hereOf(
  keys: readonly string[],
  places: ReadonlyMap<string, Place>,
  frame: Frame,
  above: number,
): string | null {
  const top = frame.offsetY + frame.barHeight + above + ROUNDING;
  return (
    keys.findLast((key) => {
      const y = yOf(key, places.get(key) ?? null, frame);
      return y !== null && y <= top;
    }) ?? null
  );
}
