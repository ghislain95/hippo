// The texts of the morning edition (news-today design D6, D7). Pure.
import { actionTexts } from '@/features/fiche/texts';
import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { formatDateAlone } from '@/ui/dates';

import type { Awaited } from './shown';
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
  linkFailed: "Impossible d'ouvrir l'article.",
  calmDay: `Un jour calme${NO_BREAK_SPACE}: rien à raconter.`,
  sourcesFailed: "Les sources n'ont pas pu être lues.",
  done: "J'ai terminé",
  /** On the last card, when there is nothing to finish. */
  backToList: 'Revenir à la liste',
  pastMornings: 'Matins précédents',
  news: 'Régler ta veille',
  noPastMorning: 'Aucun matin précédent.',
  /** How long they are kept (RG-124), under the list and when it is empty. */
  keptMornings: `Hippo garde les éditions des 7${NO_BREAK_SPACE}derniers${NO_BREAK_SPACE}jours.`,
  gone: "Cette édition n'est plus disponible.",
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
  /** On the card, over the medium « Garder » keeps. */
  toKeep: 'Média à garder',
  otherMedium: 'Autre média',
  kept: 'Gardée',
  other: 'Déjà dans ta bibliothèque',
  open: 'Ouvrir',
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
  busy: actionTexts.busy,
  unreached: 'Annulation impossible : serveur injoignable. Réessaie avec le réseau.',
  /** Session texts: the queue could not be written. */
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

/** The end of an edition; the place of its last card too, as VoiceOver reads it. */
export const END_LABEL = "Fin de l'édition";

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
    end: END_LABEL,
    next: null,
  },
} as const;

/**
 * What is known of the edition of the day while the copy does not hold it, above the one of
 * yesterday (`yesterday`) or alone (RG-122, edition-redesign design D7).
 */
export function awaitedText(why: Awaited, yesterday: boolean): string {
  switch (why) {
    case 'awaited':
      return yesterday ? `${AWAITED} En attendant, celle d'hier.` : AWAITED;
    case 'late':
      return "L'édition de ce matin n'est pas encore arrivée.";
    case 'none':
      return "Pas d'édition aujourd'hui.";
  }
}

const AWAITED = `L'édition de ce matin arrive vers 6${NO_BREAK_SPACE}h${NO_BREAK_SPACE}15.`;

/** « Aucun événement », « 1 événement », « 16 événements ». */
export function eventCount(count: number): string {
  return count === 0 ? 'Aucun événement' : `${count} ${count < 2 ? 'événement' : 'événements'}`;
}

/** What a dawn says under its title: « 6 événements », « 6 événements, lue » once the edition is read. */
export const dawnText = (events: number, read: boolean) =>
  `${eventCount(events)}${read ? ', lue' : ''}`;

/**
 * The date of a dawn: whole for VoiceOver, « Mardi 15 » on its sky, and « Décembre » above the first of
 * the month; without a month for what is no date.
 */
export function dawnDate(date: string): { label: string; day: string; month: string | null } {
  const label = formatDateAlone(date);
  if (label === null) {
    return { label: date, day: date, month: null };
  }
  const end = label.lastIndexOf(' ');
  const month = label.slice(end + 1);
  return {
    label,
    day: label.slice(0, end),
    month: `${month.charAt(0).toUpperCase()}${month.slice(1)}`,
  };
}

/**
 * « 9 événements · 5 min · 6 non lues » (RG-122): every event of the edition, the dismissed ones
 * included, then how many are not read; nothing of the reading time when the server does not tell
 * it, nor of the unread when none is left.
 */
export function summaryOf(edition: Edition, unread: number): string {
  const minutes = edition.reading_minutes;
  return [
    eventCount(eventsOf(edition)),
    minutes === null ? null : `${minutes}${NO_BREAK_SPACE}min`,
    unread === 0 ? null : `${unread}${NO_BREAK_SPACE}${unread < 2 ? 'non lue' : 'non lues'}`,
  ]
    .filter((part) => part !== null)
    .join(' · ');
}

/** What an edition without event says, and whether its sources are the reason (RG-114). */
export function emptyText(edition: Edition): string {
  return edition.sources_failed ? editionTexts.sourcesFailed : editionTexts.calmDay;
}

/** « Voir les 3 autres ». */
export const seeOthers = (count: number) => `Voir les ${count} autres`;

/** Where an event is: in which section, and whether it opens it. */
export type Place = { tech: boolean; first: boolean };

/** A word above the title of an event, and its colour. */
export type OverlinePart = {
  text: string;
  colour: 'danger' | 'warning' | 'accent' | 'textMuted';
};

const FRONT = 'À la une';

/**
 * Above the title of an event (edition-redesign design D12): « Majeur » and « Important » only
 * (RG-117), or its topic and « À la une » (RG-118); for a next step, what it brings (`step`,
 * RG-129). A level the app does not know says nothing.
 */
export function overlineOf(
  story: EditionStory,
  { tech, first }: Place,
  step: string | null = null,
): OverlinePart[] {
  if (step !== null) {
    return [{ text: step, colour: 'accent' }];
  }
  if (tech) {
    return story.topic === null
      ? []
      : [
          { text: story.topic, colour: 'accent' },
          ...(first ? [{ text: FRONT, colour: 'textMuted' as const }] : []),
        ];
  }
  switch (story.importance) {
    case 'major':
      return [{ text: 'Majeur', colour: 'danger' }];
    case 'important':
      return [{ text: 'Important', colour: 'warning' }];
    default:
      return [];
  }
}

/** « Octet » for the only medium, « 3 médias » for several (RG-119). */
export function mediaText(story: EditionStory): string {
  const media = mediaOf(story);
  return media.length === 1 ? media[0]! : `${media.length}${NO_BREAK_SPACE}médias`;
}

/** What a line says besides its title and overline. */
export type LineMarks = {
  /** « Suivie »; null when it is not followed, and for a next step, which says it above. */
  followed?: string | null;
  /** « Gardée » or « Déjà dans ta bibliothèque ». */
  kept?: string | null;
  unread?: boolean;
};

const lowered = (text: string) => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

/**
 * A line as VoiceOver reads it (edition-screen, « The list of the edition is usable with
 * VoiceOver »): its whole title, its overline, its media, whether it is followed or kept, and
 * « non lue ». A topic keeps its capital.
 */
export function labelOf(
  story: EditionStory,
  place: Place,
  { followed = null, kept = null, unread = false }: LineMarks = {},
  step: string | null = null,
): string {
  const overline = overlineOf(story, place, step).map(({ text }) =>
    place.tech && step === null && text === story.topic ? text : lowered(text),
  );
  return [
    story.title,
    ...overline,
    mediaText(story),
    followed === null ? null : lowered(followed),
    kept === null ? null : lowered(kept),
    unread ? 'non lue' : null,
  ]
    .filter((part) => part !== null)
    .join(', ');
}

/** « 1 écartée · Revoir », « 2 écartées · Revoir » (RG-133). */
export const dismissedCount = (count: number) =>
  `${count}${NO_BREAK_SPACE}${count < 2 ? 'écartée' : 'écartées'}`;

/** The dismissed events of a section (edition-redesign design D12). */
export const dismissedTexts = {
  review: 'Revoir',
  putBack: 'Remettre',
} as const;

/**
 * « 1 proche de ce que tu as écarté », « 2 proches de ce que tu as écarté » (RG-140): the events the
 * AI set aside as close to a dismissal.
 */
export const closeCount = (count: number) =>
  `${count}${NO_BREAK_SPACE}${count < 2 ? 'proche' : 'proches'} de ce que tu as écarté`;

/** The close events of a section (dismiss-learns design D8). */
export const closeTexts = {
  see: 'Voir',
  putBack: 'Remettre',
  putBackDone: 'Remis',
} as const;

/** What VoiceOver is told once a dismissed event is put back: « Remis : <titre>. » */
export const putBackText = (title: string) => `Remis${NO_BREAK_SPACE}: ${title}.`;

/** « Ressemble à : <titre> », the dismissed event a close event resembles. */
export const resemblesText = (title: string) => `Ressemble à${NO_BREAK_SPACE}: ${title}`;

/** The proposal of less room under Ta veille (RG-141, dismiss-learns design D8). */
export const lessTexts = {
  less: 'Moins',
  decline: 'Non merci',
} as const;

/** « Moins de place pour « Java et JVM » ? » */
export const lessQuestion = (name: string) =>
  `Moins de place pour «${NO_BREAK_SPACE}${name}${NO_BREAK_SPACE}»${NO_BREAK_SPACE}?`;

/** What VoiceOver is told once « Moins » is answered. */
export const lessDone = (name: string) =>
  `Moins de place pour «${NO_BREAK_SPACE}${name}${NO_BREAK_SPACE}».`;

/** What VoiceOver is told once « Non merci » is answered: the refusal lasts 30 days (RG-141). */
export const declineDone = (name: string) =>
  `Plus de proposition pour «${NO_BREAK_SPACE}${name}${NO_BREAK_SPACE}» pendant 30${NO_BREAK_SPACE}jours.`;

/** « Tu as écarté 3 de ses événements ces 7 jours. » */
export const lessReason = (dismissed: number) =>
  `Tu as écarté ${dismissed} de ses événements ces 7${NO_BREAK_SPACE}jours.`;

/** What a line tells VoiceOver it does when activated. */
export const lineHint = "Ouvre l'événement.";

/** The screen of an event (story-screen, edition-redesign design D11). */
export const storyTexts = {
  previous: 'Précédente',
  next: 'Suivante',
  /** The last card: its place, and the way to it from the last event. */
  end: 'Fin',
  dismiss: 'Pas pour moi',
  dismissHint: "L'écarte de l'édition.",
  /** Above the title of a dismissed event, while its card is there (RG-133). */
  dismissed: 'Écartée',
  titlesOnly: `Titres des médias, sans texte de l'IA.`,
  readByAi: "Lu par l'IA",
  titleOnly: `Titre seul${NO_BREAK_SPACE}: son site refuse l'IA`,
  tagHint: 'Montre ses articles.',
} as const;

/** « 3 médias », « 1 média ». */
const mediaCount = (count: number) => `${count}${NO_BREAK_SPACE}${count < 2 ? 'média' : 'médias'}`;

/** Who wrote the text of an event with sentences (RG-116, RG-119, RG-122). */
export const writtenByText = (media: number) =>
  `Résumé rédigé par l'IA d'après ${mediaCount(media)}. Elle peut se tromper${NO_BREAK_SPACE}: chaque phrase renvoie à ses articles.`;

/** « 3 sur 9 ». */
export const placeText = (place: number, count: number) => `${place} sur ${count}`;

/** The same, as VoiceOver reads it: « Événement 3 sur 9 ». */
export const placeLabel = (place: number, count: number) => `Événement ${placeText(place, count)}`;

/** The tag after a sentence: its first medium, and « +2 » for the others. */
export const tagText = (media: readonly string[]) =>
  media.length < 2 ? (media[0] ?? '') : `${media[0]}${NO_BREAK_SPACE}+${media.length - 1}`;

/**
 * What VoiceOver says of a tag: its text first, as Voice Control names it by what it shows, then the
 * other media: « La Dune +2, avec Octet et Le Cap ».
 */
export function tagLabel(media: readonly string[]): string {
  const others = media.slice(1);
  if (others.length === 0) {
    return tagText(media);
  }
  const last = others.at(-1)!;
  const named = others.length < 2 ? last : `${others.slice(0, -1).join(', ')} et ${last}`;
  return `${tagText(media)}, avec ${named}`;
}

/**
 * The title of the list of the articles: « Les 3 médias · 2 lus par l'IA », « Le média · lu par
 * l'IA »; without the second part when the server does not tell what the AI may read (`read` null).
 */
export function mediaListText(media: number, read: number | null): string {
  const named = media < 2 ? 'Le média' : `Les ${mediaCount(media)}`;
  if (read === null) {
    return named;
  }
  const told =
    media < 2
      ? read === 0
        ? "pas lu par l'IA"
        : "lu par l'IA"
      : read === 0
        ? "aucun lu par l'IA"
        : `${read} ${read < 2 ? 'lu' : 'lus'} par l'IA`;
  return `${named} · ${told}`;
}
