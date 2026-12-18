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
    title: 'Ta veille',
    empty: "Rien d'utile à tes thèmes.",
  },
  titlesOnly: 'Les titres seuls, sans texte rédigé.',
  alsoIn: 'Aussi dans',
  linkFailed: "Impossible d'ouvrir l'article.",
  calmDay: `Un jour calme${NO_BREAK_SPACE}: rien à raconter.`,
  sourcesFailed: "Les sources n'ont pas pu être lues.",
  done: "J'ai terminé",
  pastMornings: 'Matins précédents',
  news: 'Régler ta veille',
  noPastMorning: 'Aucun matin précédent.',
  gone: "Cette édition n'est plus disponible.",
  byAi: "Texte rédigé par l'IA à partir des médias cités.",
  byMedia: "Titres des médias, sans texte de l'IA.",
  /** What the mark beside a medium means, then as VoiceOver reads it after its name. */
  mark: "Média qui accepte l'IA",
  markLabel: "accepte l'IA",
} as const;

/** « Tu suis », the next steps of the followed events (news-follow design D14, RG-129). */
export const followedTexts = {
  title: 'Tu suis',
  disagreement: 'Les médias ne disent pas la même chose',
  yesterday: 'Hier',
  thread: 'Voir le fil',
} as const;

/** The step before a next step, as VoiceOver reads it: « Avant, hier : <its title> ». */
export const previousLabel = (day: string, title: string) =>
  `Avant, ${day.charAt(0).toLowerCase()}${day.slice(1)}${NO_BREAK_SPACE}: ${title}`;

/**
 * The line under « Tu suis »: how many followed events had nothing new, or that the AI could not
 * look (`followed_quiet` null); null when nothing is to be said, and for an edition of a server
 * older than the follows (`undefined`).
 */
export function quietLine(quiet: number | null | undefined, steps: number): string | null {
  if (quiet === undefined || quiet === 0) {
    return null;
  }
  if (quiet === null) {
    const which = steps > 0 ? 'des autres nouvelles' : 'des nouvelles';
    return `L'IA n'a pas pu chercher la suite ${which} que tu suis.`;
  }
  if (steps > 0) {
    return quiet === 1
      ? "Rien de nouveau sur l'autre nouvelle que tu suis."
      : `Rien de nouveau sur les ${quiet}${NO_BREAK_SPACE}autres nouvelles que tu suis.`;
  }
  return quiet === 1
    ? 'Rien de nouveau sur la nouvelle que tu suis.'
    : `Rien de nouveau sur les ${quiet}${NO_BREAK_SPACE}nouvelles que tu suis.`;
}

/** Keeping a news item (news-keep design D5 to D7, RG-125). */
export const keepTexts = {
  keep: 'Garder',
  keepLink: 'Garder le lien',
  otherMedium: 'Autre média',
  kept: 'Gardée',
  /** A page captured otherwise, folded then unfolded. */
  foldedOther: 'Dans ta bibliothèque',
  other: 'Déjà dans ta bibliothèque',
  open: 'Ouvrir',
  undo: 'Annuler',
  waiting: 'Sur cet iPhone. Partira au retour du réseau.',
  notSent: 'Sur cet iPhone, pas encore envoyée.',
  ficheReady: 'Sa fiche est prête.',
  failed: 'Analyse en échec',
  private: 'Privé, sans fiche',
  /** The list of « Autre média ». */
  choose: 'Quel article garder ?',
  chooseHint: 'Un seul devient un élément.',
  cancel: 'Annuler',
  worked: 'Tu as déjà travaillé sur cet élément : supprime-le depuis sa fiche.',
  /** Session text: the AI has begun since the last sync, the user has done nothing. */
  analysed: "L'analyse de cet élément a commencé : supprime-le depuis sa fiche.",
  busy: 'Une autre action est en cours. Réessaie dans un instant.',
  unreached: 'Annulation impossible : serveur injoignable. Réessaie avec le réseau.',
  /** Session texts: the queue could not be written. */
  notKept: 'Enregistrement impossible',
  notKeptHint: "La nouvelle n'a pas pu être gardée sur l'iPhone. Réessaie.",
  notUndone: 'Annulation impossible',
  notUndoneHint: 'La nouvelle est toujours gardée. Réessaie.',
} as const;

/** What « Garder » will do, said before it: the medium, and whether there will be a fiche. */
export function offerText(name: string, accepts: boolean): string {
  return accepts
    ? `${name}, avec sa fiche la nuit prochaine.`
    : `${name}, sans fiche${NO_BREAK_SPACE}: son site refuse l'IA.`;
}

/** A medium in the list of « Autre média ». */
export const choiceText = (name: string, accepts: boolean) =>
  accepts ? name : `${name}${NO_BREAK_SPACE}: sans fiche`;

/** « Octet · fiche la nuit prochaine ». */
export const nightText = (name: string) => `${name} · fiche la nuit prochaine`;

/** « Octet · analyse en cours cette nuit ». */
export const analysingText = (name: string) => `${name} · analyse en cours cette nuit`;

/** « Le Cap, sans fiche ». */
export const withoutFicheText = (name: string) => `${name}, sans fiche`;

/** A control of an event, as VoiceOver reads it: « Garder, Arvenel… ». */
export const controlLabel = (control: string, story: EditionStory) => `${control}, ${story.title}`;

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

/**
 * An event as VoiceOver reads it: its whole title, then its caption, whether it is followed or a
 * next step, and where it is kept.
 */
export function labelOf(
  story: EditionStory,
  place: Place,
  kept: string | null = null,
  followed: string | null = null,
): string {
  const { strong, rest } = captionOf(story, place);
  return [
    story.title,
    place.tech ? strong : strong?.toLowerCase(),
    ...rest.map((part) => (part === FRONT ? part.toLowerCase() : part)),
    followed?.toLowerCase(),
    kept?.toLowerCase(),
  ]
    .filter((part) => part != null)
    .join(', ');
}
