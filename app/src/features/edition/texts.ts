// The texts of the morning edition (news-today design D6, D7). Pure.
import { NO_BREAK_SPACE } from '@/features/library/itemText';

import type { ShownEdition } from './shown';
import { eventsOf, mediaOf, type Edition, type EditionStory } from './stories';

export const editionTexts = {
  general: {
    title: 'Actualités',
    empty: 'Rien de marquant.',
  },
  tech: {
    title: 'Veille tech',
    empty: "Rien d'utile à tes sujets.",
  },
  titlesOnly: 'Les titres seuls, sans texte rédigé.',
  alsoIn: 'Aussi dans',
  linkFailed: "Impossible d'ouvrir l'article.",
  calmDay: 'Un jour calme : rien à raconter.',
  sourcesFailed: "Les sources n'ont pas pu être lues.",
  done: "J'ai terminé",
  pastMornings: 'Matins précédents',
  noPastMorning: 'Aucun matin précédent.',
  gone: "Cette édition n'est plus disponible.",
} as const;

const NEXT = `Prochaine édition vers 6${NO_BREAK_SPACE}h${NO_BREAK_SPACE}15.`;

/** The edition of the day, and the one of the day before between midnight and 05:00. */
export const morningTexts = {
  today: {
    title: "L'édition du matin",
    read: 'Édition du matin lue',
    end: "C'est tout pour ce matin",
    next: NEXT,
  },
  yesterday: {
    title: "L'édition d'hier",
    read: "Édition d'hier lue",
    end: "Fin de l'édition",
    next: null,
  },
} as const;

export const missingTexts: Record<Extract<ShownEdition, { kind: 'missing' }>['why'], string> = {
  awaited: NEXT,
  late: "L'édition de ce matin n'est pas encore arrivée.",
  none: "Pas d'édition aujourd'hui.",
};

/** « Aucun événement », « 1 événement », « 16 événements ». */
export function eventCount(count: number): string {
  return count === 0 ? 'Aucun événement' : `${count} ${count < 2 ? 'événement' : 'événements'}`;
}

/** « 16 événements · 6 min de lecture ». */
export function summaryOf(edition: Edition): string {
  const minutes = edition.reading_minutes;
  const events = eventCount(eventsOf(edition));
  return minutes === null ? events : `${events} · ${minutes}${NO_BREAK_SPACE}min de lecture`;
}

/** What an edition without event says, and whether its sources are the reason (RG-114). */
export function emptyText(edition: Edition): string {
  return edition.sources_failed ? editionTexts.sourcesFailed : editionTexts.calmDay;
}

/** « Voir les 3 autres ». */
export const seeOthers = (count: number) => `Voir les ${count} autres`;

/** Where an event is: in which section, and whether it opens it. */
export type Place = { tech: boolean; first: boolean };

/**
 * Under the title of an event: its importance, the two highest levels only, or its topic, which
 * stand out; then « À la une » and its media (RG-117, RG-118). A level the app does not know says
 * nothing.
 */
export function captionOf(
  story: EditionStory,
  { tech, first }: Place,
): { strong: string | null; rest: string[] } {
  const media = mediaOf(story);
  const told = media.length === 1 ? media : [`${media.length} médias`];
  if (tech) {
    return { strong: story.topic, rest: story.topic !== null && first ? [FRONT, ...told] : told };
  }
  return { strong: importanceOf(story), rest: told };
}

const FRONT = 'À la une';

function importanceOf({ importance }: EditionStory): string | null {
  switch (importance) {
    case 'major':
      return 'Majeur';
    case 'important':
      return 'Important';
    default:
      return null;
  }
}

/** An event as VoiceOver reads it: its whole title, then its caption. */
export function labelOf(story: EditionStory, place: Place): string {
  const { strong, rest } = captionOf(story, place);
  const importance = importanceOf(story);
  return [
    story.title,
    place.tech ? strong : importance?.toLowerCase(),
    ...rest.map((part) => (part === FRONT ? part.toLowerCase() : part)),
  ]
    .filter((part) => part != null)
    .join(', ');
}
