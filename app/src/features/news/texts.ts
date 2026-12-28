// The texts of the page « Ta veille » (news-sources design D11; mockups of 2026-12-17). Pure.
import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { formatUsd } from '@/features/settings/statsText';
import { formatAgo, formatWhen } from '@/ui/dates';

import {
  topicsUsing,
  type FoundFeed,
  type NewsChoices,
  type NewsFeed,
  type TopicWeight,
} from './choices';

const NBSP = NO_BREAK_SPACE;

/** The weights of a topic, in the order of the page (RG-141). */
export const weightNames: Record<TopicWeight, string> = {
  more: 'Plus',
  normal: 'Normal',
  less: 'Moins',
};

/** How many events of a topic an edition holds at most (RG-141). */
const EVENTS: Record<TopicWeight, number> = { more: 3, normal: 2, less: 1 };

/** « 2 événements au plus ». */
export const weightEvents = (weight: TopicWeight): string =>
  `${EVENTS[weight]} ${EVENTS[weight] < 2 ? 'événement' : 'événements'} au plus`;

/** What VoiceOver calls the gauge of a topic. */
export const weightLabel = (topic: string): string => `Place de ${topic} dans Ta veille`;

export const newsTexts = {
  sides: 'Côté',
  topics: 'Thèmes',
  sources: 'Sources',
  nextEdition: 'Un changement compte dès la prochaine édition.',

  general: 'Actualité générale',
  news: 'Actualités',
  followed: 'Ce que tu suis',
  noTopic: 'Tu ne suis aucun thème. Touche + pour en créer un.',
  create: 'Créer un thème',
  perMorning: '10 événements au plus par matin, 1 à 3 par thème selon sa place.',
  proposed: 'Proposés par Hippo',
  proposedHint: 'Montre ses mots et ses sources',
  cost: 'Coût des éditions ce mois-ci',
  costNote:
    "Compté dans ton budget total. Au plafond, l'édition donne les titres seuls jusqu'au 1er du mois.",

  toWatch: 'À regarder',
  used: 'Utilisées par tes thèmes',
  unused: 'Sans thème',
  cutGroup: 'Coupées',
  yourSources: 'Tes sources',
  noSource: "Tu n'as aucune source.",
  /** Under the title that has the plus. */
  noSourceYet: "Tu n'as aucune source. Touche + pour en ajouter une.",
  add: 'Ajouter une source',
  opensSource: 'Ouvre la source',

  words: "Ce qui t'intéresse, avec tes mots",
  /** The events dismissed in the editions the iPhone holds (RG-133, dismiss-learns design D8). */
  dismissedWeek: `Écartés ces 7${NBSP}jours`,
  dismissedFollowed: 'Tu suis',
  dismissedTech: 'Ta veille',
  /** The weight of a topic (RG-141, dismiss-learns design D8). */
  weight: 'Place dans Ta veille',
  weightNote: `Plus${NBSP}: 3 événements au plus. Normal${NBSP}: 2. Moins${NBSP}: 1.`,
  changeWords: 'Modifier',
  wordsHint: 'Change le nom et les mots',
  itsSources: 'Ses sources',
  sorting:
    "L'IA range chaque article dans le thème qui lui va le mieux, quelle que soit sa source.",
  retainedMeaning: `«${NBSP}Retenu${NBSP}»${NBSP}: l'article est entré dans une édition.`,
  withoutSource: "Sans source à lui, ce thème est cherché par l'IA dans toutes tes autres sources.",
  stop: 'Ne plus suivre ce thème',
  notProposed: "Ce thème n'est plus proposé.",
  topicGone: "Ce thème n'existe plus.",

  inFrench: 'En français',
  inEnglish: 'En anglais',
  otherLanguages: 'Autres langues',
  linkOnly: 'Titres et liens seulement',
  linkOnlyNote:
    "Ces médias refusent que l'IA les lise. Ils comptent pour juger l'importance d'un événement, mais leur texte n'est jamais résumé.",
  proposedSources: 'Proposées par Hippo',

  read: 'Lire cette source',
  usedBy: 'Utilisée par',
  noTopicForIt: "Aucun thème suivi ne peut l'utiliser.",
  facts: 'En bref',
  needsTopic: "Sans aucun thème, une source n'est plus lue.",
  linkOnlyFeed: "Titres et liens seulement : ce site refuse que l'IA le lise.",
  linkOnlyTopics: 'Elle ne peut servir que les thèmes pour lesquels Hippo la propose.',
  notAFailure: "Ce n'est pas une panne.",
  retriesAlone: 'Hippo réessaie seul, une fois par jour.',
  retry: 'Réessayer maintenant',
  retrying: 'Essai en cours…',
  changeAddress: "Changer l'adresse",
  cut: 'Couper cette source',
  stillUnreachable: 'Le site ne répond toujours pas.',
  stillNoFeed: "L'adresse ne donne toujours pas de flux.",
  linkGone: "Ce thème ou cette source n'existe plus.",
  feedGone: "Cette source n'existe plus.",

  busy: 'Un changement était déjà en cours. Refais ce geste.',
  noAnswer: 'Pas de réponse du NAS',
  maybeCreated: 'Le thème a peut-être été créé. Regarde dans ta veille avant de recommencer.',
  maybeAdded: 'La source a peut-être été ajoutée. Regarde dans ta veille avant de recommencer.',

  reading: 'Lecture de ta veille…',
  readingText: 'Hippo demande tes thèmes et tes sources au NAS.',
  offline: 'Hors ligne',
  setWhenUp: 'Ta veille se règle quand le NAS répond.',
  outdated: 'Pas encore là',
  outdatedText: 'Cette page arrive avec la prochaine mise à jour du NAS.',
  failed: "Le NAS n'a pas pu répondre",
  failedText: 'Ta veille se règle quand il répond. Réessaie dans un instant.',
  tryAgain: 'Réessayer',
  tryingAgain: 'Lecture…',
} as const;

/** The form of a topic: a proposal to follow, a topic to change, one to create. */
export const formTexts = {
  follow: { title: 'Suivre un thème', send: 'Suivre ce thème', words: 'Ce que Hippo cherchera' },
  change: { title: 'Modifier le thème', send: 'Enregistrer', words: newsTexts.words },
  create: { title: newsTexts.create, send: 'Créer', words: newsTexts.words },
  name: 'Nom',
  cancel: 'Annuler',
  toTheAi: `Ces mots partent à l'IA chaque matin${NBSP}: n'y mets rien de personnel.`,
  facts: 'Des faits et leurs sources, jamais un conseil.',
  untick: 'Ses sources, décoche celles que tu ne veux pas',
  nameTaken: 'Un autre thème porte déjà ce nom.',
  placeholder: "Ce que tu veux lire, et ce que tu n'aimerais pas",
} as const;

/** The sheet of a source: added, or given another address. */
export const sheetTexts = {
  address: 'Adresse du site',
  newAddress: 'Nouvelle adresse',
  placeholder: 'exemple.fr',
  search: 'Chercher',
  searching: "Hippo cherche le flux du site. Cela peut prendre jusqu'à 30 secondes.",
  stopSearch: 'Arrêter la recherche',
  found: 'Flux trouvé',
  aiAllowed: "L'IA a le droit de lire ce site.",
  aiRefused: "Ce site refuse que l'IA le lise.",
  refusedForTopic:
    'Dans un thème, ses articles ne pourraient pas être jugés : il ne peut pas y entrer.',
  refusedForGeneral:
    "Il compte pour juger l'importance d'un événement, mais son texte ne sera jamais résumé.",
  where: 'Où la mettre',
  toGeneral: 'Elle ira dans tes Actualités.',
  forTopics: 'Pour quels thèmes',
  inTopics: 'Tes thèmes',
  inGeneral: newsTexts.news,
  add: 'Ajouter',
  adding: 'Ajout en cours…',
  useAddress: 'Utiliser cette adresse',
  changing: 'Changement en cours…',
  held: 'Tu la suis déjà',
  heldGeneral: 'Elle est dans tes Actualités : elle ne sert aucun thème.',
  heldCut: 'Elle est coupée.',
  heldUnused: "Aucun thème ne l'utilise.",
  open: 'Voir cette source',
  others: 'Ou une de tes autres sources',
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

/** When a source is asked whose last attempt is not known, or was cleared. */
const SOON = 'dans les 15 minutes';

/** Whole days since a date, one at least. */
function daysSince(date: string, now: number): string {
  const days = Math.max(1, Math.floor((now - Date.parse(date)) / DAY_MS));
  return `${days}${NBSP}${days < 2 ? 'jour' : 'jours'}`;
}

/** « 7 par jour », « 3 par semaine »; null when the pace is not known. */
export function paceText(perWeek: number | null): string | null {
  if (perWeek === null) {
    return null;
  }
  if (perWeek === 0) {
    return 'aucun article en 7 jours';
  }
  return perWeek < 7 ? `${perWeek} par semaine` : `${Math.round(perWeek / 7)} par jour`;
}

const LANGUAGES: ReadonlyMap<string, string> = new Map([
  ['fr', 'français'],
  ['en', 'anglais'],
  ['de', 'allemand'],
  ['es', 'espagnol'],
  ['it', 'italien'],
  ['nl', 'néerlandais'],
  ['pt', 'portugais'],
]);

/** « en anglais »; null when the source does not say it. */
export function languageText(language: string | null): string | null {
  return language === null ? null : `en ${LANGUAGES.get(language) ?? `langue « ${language} »`}`;
}

/** « EN », beside a name; null for a source in French. */
export const languageBadge = (language: string | null): string | null =>
  language === null || language === 'fr' ? null : language.toUpperCase();

export const retainedText = (count: number): string =>
  `${count === 0 ? 'aucun retenu' : count === 1 ? '1 retenu' : `${count} retenus`} en 30 jours`;

export const sourceCount = (count: number): string =>
  `${count} ${count < 2 ? 'source' : 'sources'}`;

/** « 1 ne répond plus », « 2 ne répondent plus ». */
export const failingCount = (count: number): string =>
  `${count} ${count < 2 ? 'ne répond plus' : 'ne répondent plus'}`;

/** What is not usual about a source, from its status alone; null for one that is read. */
export function stateText(feed: NewsFeed, now: number): string | null {
  switch (feed.status) {
    case 'cut':
      return 'Coupée';
    case 'unused':
      return `Plus lue${NBSP}: aucun thème ne l'utilise`;
    case 'failing':
      return `Ne répond plus depuis ${daysSince(feed.failing_since ?? '', now)}`;
    case 'silent':
      return `Rien de neuf depuis ${daysSince(feed.last_article_at ?? '', now)}`;
    default:
      return feed.last_attempt_at === null ? `Lue ${SOON}` : null;
  }
}

/** The topics of a source; null without any. Their number when all of them use it. */
export function usersText(choices: NewsChoices, feedId: number): string | null {
  const users = topicsUsing(choices, feedId);
  if (users.length >= 3 && users.length === choices.topics.length) {
    return `Tes ${users.length} thèmes`;
  }
  return users.length === 0 ? null : users.map(({ name }) => name).join(', ');
}

export const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
export const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Parts of a label, as VoiceOver reads them after each other. */
export const spoken = (...parts: (string | null)[]): string =>
  parts
    .filter((part) => part !== null)
    .map((part, i) => (i === 0 ? part : part.replaceAll(NBSP, ' ')))
    .join(', ');

/** A source as VoiceOver reads its row. */
export function feedLabel(feed: NewsFeed, users: string | null, now: number): string {
  const state = stateText(feed, now);
  return spoken(
    feed.name,
    languageText(feed.language),
    users,
    state === null ? null : lowerFirst(state),
  );
}

const FAILURES: ReadonlyMap<string | null, string> = new Map([
  ['status', 'Le site renvoie une erreur.'],
  ['timeout', 'Le site met trop de temps à répondre.'],
  ['not_feed', "L'adresse ne donne plus de flux."],
  ['blocked', "L'adresse mène à un réseau local, que Hippo ne lit jamais."],
  ['unreachable', 'Le site est introuvable.'],
  ['network', 'La connexion au site échoue.'],
]);

/** Why a source fails; a reason a newer server adds is told without detail. */
export const failureText = (reason: NewsFeed['failure']): string =>
  FAILURES.get(reason) ?? 'Le site ne donne pas de réponse utilisable.';

/** What is known of a source, a line each. Its answers are told from the first failed reading. */
export function factsOf(feed: NewsFeed, now: number): [label: string, value: string][] {
  const when = (date: string | null, otherwise: string) =>
    date === null ? otherwise : formatWhen(Date.parse(date), now);
  const facts: [string, string][] = [];
  // Nothing is asked to a source that is cut or unused: what it last answered is of no use.
  const isAsked = feed.status !== 'cut' && feed.status !== 'unused';
  if (isAsked && feed.failing_since !== null) {
    facts.push(['Dernière réponse', when(feed.last_success_at, 'Jamais')]);
    if (feed.last_attempt_at !== null) {
      facts.push(['Dernier essai', when(feed.last_attempt_at, '')]);
    }
  }
  if (isAsked && feed.last_attempt_at === null) {
    facts.push(['Prochaine lecture', upperFirst(SOON)]);
  }
  facts.push(['Retenus en 30 jours', String(feed.retained)]);
  if (feed.last_article_at !== null) {
    facts.push(['Dernier article', when(feed.last_article_at, '')]);
  }
  if (feed.site !== '') {
    facts.push(['Site', feed.site]);
  }
  return facts;
}

/** What a silent source is: its site answers. It has said nothing for a month at least. */
export const silentText = (feed: NewsFeed, now: number): string =>
  `Son site répond, mais il n'a rien publié depuis le ${formatWhen(
    Date.parse(feed.last_article_at ?? ''),
    now,
  )}.`;

/** « En français, 7 par jour ». */
export const describeFound = (feed: Pick<FoundFeed, 'language' | 'articles_per_week'>): string =>
  upperFirst(
    [languageText(feed.language), paceText(feed.articles_per_week)]
      .filter((part) => part !== null)
      .join(', '),
  );

/** « 0,41 $ sur 1,50 $ ». */
export const costText = (
  choices: Pick<NewsChoices, 'editions_cost_usd' | 'editions_cap_usd'>,
): string => `${formatUsd(choices.editions_cost_usd)} sur ${formatUsd(choices.editions_cap_usd)}`;

/** « Choix lus il y a 12 min. ». */
export const choicesAge = (answeredAt: number, now: number): string =>
  `Choix lus ${formatAgo(answeredAt, now)}.`;

const NAME_LIMIT = 40;
const WORDS_LIMIT = 500;

/** What the server keeps of a name or of words. */
export const collapsed = (text: string): string => text.trim().replaceAll(/\s+/gu, ' ');

function limitError(text: string, limit: number): string | null {
  const { length } = [...collapsed(text)];
  return length > limit ? `${limit} caractères au plus. Il y en a ${length}.` : null;
}

export const nameError = (name: string) => limitError(name, NAME_LIMIT);
export const wordsError = (words: string) => limitError(words, WORDS_LIMIT);

export const stopConfirmation = (name: string) => ({
  title: `Ne plus suivre «${NBSP}${name}${NBSP}»${NBSP}?`,
  message:
    'Tes mots et ses liens seront oubliés. Tes sources restent, et les éditions déjà faites ne changent pas.',
  verb: 'Ne plus suivre',
});

export const tieText = (topic: string) => `Utiliser pour «${NBSP}${topic}${NBSP}»`;
export const heldBy = (users: string) => `Pour${NBSP}: ${users}.`;

// Said once a sheet is closed.
export const addedText = (source: string) => `${source} ajoutée`;
export const followedText = (topic: string) => `${topic} suivi`;
export const movedText = (source: string) => `Adresse de ${source} changée`;
