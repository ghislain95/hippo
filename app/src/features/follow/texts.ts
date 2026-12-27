// The texts of the followed events (news-follow design D14), those of the mockups validated by
// Ghislain; the line of an event whose media refuse the AI, the one of the limit and the one of a
// morning the AI could not look are proposed by the design. Pure.
import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { FOLLOW_LIMIT } from '@/features/offline/follows';
import { formatDayOfMonth } from '@/ui/dates';

const nb = NO_BREAK_SPACE;
const colon = `${nb}:`;
/** The separator « · », never at the start of a line. */
const dot = `${nb}· `;

export const followTexts = {
  follow: 'Suivre',
  followHint: 'La suite, les matins où il y a du nouveau.',
  followed: 'Suivie',
  unfollow: 'Ne plus suivre',
  waiting: 'Sur cet iPhone. Partira au retour du réseau.',
  fromNext: 'Dès la prochaine édition',
  refused: `Pas de suivi possible${colon} ses médias refusent l'IA.`,
  limit: `Tu suis déjà ${FOLLOW_LIMIT}${nb}nouvelles. Arrête-en une pour suivre celle-ci.`,
  seeAll: 'Voir les nouvelles suivies',
  /** Session texts: the queue could not be written. */
  notKept: 'Enregistrement impossible',
  notKeptHint: "Le geste n'a pas pu être gardé sur l'iPhone. Réessaie.",
} as const;

/**
 * What a state of an event says in one line, for a place that has no room for more (a toast after a
 * swipe): « Suivie · Dès la prochaine édition », « Suivie · Sur cet iPhone. Partira au retour du
 * réseau. »; null when nothing is to be said.
 */
export function stateLine(
  state:
    | { kind: 'none' | 'refused' | 'notFollowed' | 'limit' }
    | { kind: 'followed' | 'waiting'; detail: string },
): string | null {
  switch (state.kind) {
    case 'none':
      return null;
    case 'refused':
      return followTexts.refused;
    case 'limit':
      return followTexts.limit;
    case 'notFollowed':
      return followTexts.followHint;
    case 'followed':
    case 'waiting':
      return `${followTexts.followed}${dot}${state.detail}`;
  }
}

/** The list and the thread. */
export const listTexts = {
  title: 'Nouvelles suivies',
  active: 'Suivies',
  stopped: 'Arrêtées',
  news: 'Du nouveau ce matin',
  none: 'Aucune nouvelle suivie',
  howToFollow: `Ouvre un événement de l'édition et touche «${nb}Suivre${nb}».`,
  quietByItself: `Sans nouvelle pendant 14${nb}jours`,
  byAi: "Textes rédigés par l'IA à partir des médias cités.",
  stop: 'Ne plus suivre',
  resume: 'Suivre de nouveau',
  stopsAlone: `S'arrête seule après 14${nb}jours sans nouveauté.`,
  resumable: `Tu peux la reprendre pendant 30${nb}jours.`,
  gone: "Cette nouvelle suivie n'est plus disponible.",
  linkFailed: "Impossible d'ouvrir l'article. Réessaie.",
} as const;

/** « 15 décembre »; the day as it is written when it cannot be read. */
export const dayOfMonth = (date: string) => formatDayOfMonth(date) ?? date;

/** « Depuis le 15 décembre ». */
export const sinceText = (date: string) => `Depuis le ${dayOfMonth(date)}`;

/** « 3 sur 10 au plus. Pas de notification. » */
export const countText = (active: number) =>
  `${active} sur ${FOLLOW_LIMIT} au plus. Pas de notification.`;

/** « 3 matins avec du nouveau », for VoiceOver: what the dots of a thread show; null for the first alone. */
export const newMornings = (steps: number): string | null =>
  steps < 2 ? null : `${steps} matins avec du nouveau`;

/** « Nouvelles suivies · 3 ». */
export const lineText = (active: number) => `${listTexts.title}${dot}${active}`;

/** « Suivie depuis le 15 décembre ». */
export const followedSince = (date: string) => `Suivie depuis le ${dayOfMonth(date)}`;

/** « Arrêtée · effacée le 16 janvier ». */
export const stoppedThread = (deletedOn: string) =>
  `Arrêtée${dot}effacée le ${dayOfMonth(deletedOn)}`;

/** « Arrêtée le 18 décembre · effacée le 17 janvier », or after 14 quiet mornings. */
export function stoppedCaption(
  by: 'user' | 'quiet' | null,
  stoppedOn: string,
  deletedOn: string,
): string {
  const stopped = by === 'quiet' ? listTexts.quietByItself : `Arrêtée le ${dayOfMonth(stoppedOn)}`;
  return `${stopped}${dot}effacée le ${dayOfMonth(deletedOn)}`;
}

/** « Rien de nouveau depuis hier », « … depuis le 12 décembre · s'arrête seule le 26 ». */
export function quietCaption(sinceYesterday: boolean, lastStepOn: string, stopsOn: string | null) {
  const since = sinceYesterday ? 'hier' : `le ${dayOfMonth(lastStepOn)}`;
  const quiet = `Rien de nouveau depuis ${since}`;
  // The day alone, as the mockups: « le 26 », « le 1er ».
  return stopsOn === null
    ? quiet
    : `${quiet}${dot}s'arrête seule le ${dayOfMonth(stopsOn).split(' ')[0]}`;
}

/** Under the title of a next step: « Du nouveau depuis hier », « … depuis le 12 décembre ». */
export function stepCaption(previousOn: string | null, yesterday: string): string {
  if (previousOn === null) {
    return 'Du nouveau';
  }
  return `Du nouveau depuis ${previousOn === yesterday ? 'hier' : `le ${dayOfMonth(previousOn)}`}`;
}
