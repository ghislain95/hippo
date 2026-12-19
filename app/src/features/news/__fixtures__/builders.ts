// Builders of the answer of GET /api/news, typed by the contract. Fictitious sources, but for the
// names of the catalogue (the repository is public).
import type {
  CatalogueFeed,
  CatalogueTopic,
  FoundFeed,
  NewsChoices,
  NewsFeed,
  NewsTopic,
} from '../choices';

/** The morning of the scenarios. */
export const NOW = '2026-12-17T10:00:00+01:00';

const DAY_MS = 24 * 60 * 60 * 1000;
export const daysAgo = (days: number) => new Date(Date.parse(NOW) - days * DAY_MS).toISOString();

const slug = (name: string) => name.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-');

/** A French source of a topic, read, of one article a day, two of which entered an edition. */
export function aFeed(id: number, name: string, overrides: Partial<NewsFeed> = {}): NewsFeed {
  return {
    id,
    name,
    media: name,
    site: `${slug(name)}.example.com`,
    url: `https://${slug(name)}.example.com/feed`,
    section: 'tech',
    language: 'fr',
    link_only: false,
    status: 'read',
    articles_per_week: 7,
    retained: 2,
    last_article_at: daysAgo(1),
    last_success_at: daysAgo(0),
    last_attempt_at: daysAgo(0),
    failing_since: null,
    failure: null,
    ...overrides,
  };
}

export const aGeneralFeed = (id: number, name: string, overrides: Partial<NewsFeed> = {}) =>
  aFeed(id, name, { section: 'general', ...overrides });

/** What makes a source fail for `days` days. */
export const failing = (days: number): Partial<NewsFeed> => ({
  status: 'failing',
  failing_since: daysAgo(days),
  last_success_at: daysAgo(days),
  last_attempt_at: daysAgo(0),
  failure: 'status',
});

export const silent = (days: number): Partial<NewsFeed> => ({
  status: 'silent',
  articles_per_week: 0,
  retained: 0,
  last_article_at: daysAgo(days),
});

export function aTopic(
  id: number,
  name: string,
  feedIds: number[] = [],
  overrides: Partial<NewsTopic> = {},
): NewsTopic {
  return {
    id,
    key: null,
    name,
    text: `Les mots de ${name}.`,
    weight: 'normal',
    feed_ids: feedIds,
    ...overrides,
  };
}

export function aProposedFeed(name: string, overrides: Partial<CatalogueFeed> = {}): CatalogueFeed {
  return {
    key: slug(name),
    name,
    site: `${slug(name)}.example.com`,
    language: 'fr',
    articles_per_week: 7,
    note: null,
    ticked: true,
    feed_id: null,
    ...overrides,
  };
}

export function aProposedTopic(
  key: string,
  name: string,
  feeds: CatalogueFeed[] = [],
): CatalogueTopic {
  return { key, name, text: `Hippo cherche ${name}.`, feeds };
}

type Given = Partial<Omit<NewsChoices, 'catalogue'>> & {
  proposed?: CatalogueTopic[];
  general?: CatalogueFeed[];
};

export function aChoices({ proposed = [], general = [], ...overrides }: Given = {}): NewsChoices {
  return {
    topics: [],
    feeds: [],
    catalogue: { topics: proposed, general },
    editions_cost_usd: 0.4121,
    editions_cap_usd: 1.5,
    ...overrides,
  };
}

/** What a search finds: seven articles a day in French, its three titles. */
export function aFound(overrides: Partial<FoundFeed> = {}): FoundFeed {
  return {
    url: 'https://korben.info/feed',
    name: 'Korben',
    site: 'korben.info',
    language: 'fr',
    articles_per_week: 49,
    titles: [
      'Un outil libre pour surveiller son NAS',
      'Cinq images à connaître',
      'Sauvegarder ses photos',
    ],
    link_only: false,
    feed_id: null,
    ...overrides,
  };
}

/** The sixteen topics of the catalogue, by key, as Hippo names them. */
export const SIXTEEN = [
  ['java', 'Java et JVM'],
  ['ai', 'IA pour le dev'],
  ['infra', 'Infra et DevOps'],
  ['databases', 'Bases de données'],
  ['companies', 'Entreprises et innovations'],
  ['finance', 'Bourse et investissement'],
  ['security', 'Sécurité informatique'],
  ['linux', 'Linux et auto-hébergement'],
  ['web', 'Développement web et mobile'],
  ['apple', 'Produits Apple'],
  ['space', 'Espace et sciences'],
  ['energy', 'Énergie et climat'],
  ['games', 'Jeux vidéo'],
  ['movies', 'Cinéma et séries'],
  ['cars', 'Automobile et mobilité'],
  ['garden', 'Plantes et jardin'],
] as const;

export const sixteenTopics = () => SIXTEEN.map(([key, name]) => aProposedTopic(key, name));

/** The five followed at the start, numbered from 1. */
export const fiveTopics = (feedIds: number[] = []) =>
  SIXTEEN.slice(0, 5).map(([key, name], i) => aTopic(i + 1, name, feedIds, { key }));
