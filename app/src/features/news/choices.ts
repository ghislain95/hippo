// What the user chose of the watch and what Hippo proposes (news-sources design D6, D11): what each
// screen shows of one answer of GET /api/news. Pure.
import type { components } from '@/api/schema.gen';
import { byName } from '@/features/offline/categoryTree';

type Schemas = components['schemas'];
export type NewsChoices = Schemas['NewsChoices'];
export type NewsTopic = Schemas['NewsTopic'];
export type TopicWeight = Schemas['TopicWeight'];
export type NewsFeed = Schemas['NewsFeed'];
export type CatalogueTopic = Schemas['CatalogueTopic'];
export type CatalogueFeed = Schemas['CatalogueFeed'];
export type FoundFeed = Schemas['FoundFeed'];

export const topicOf = ({ topics }: NewsChoices, id: number): NewsTopic | null =>
  topics.find((topic) => topic.id === id) ?? null;

export const feedOf = ({ feeds }: NewsChoices, id: number | null): NewsFeed | null =>
  feeds.find((feed) => feed.id === id) ?? null;

/** The followed topics a source serves, cut or not. */
export const topicsUsing = ({ topics }: NewsChoices, feedId: number): NewsTopic[] =>
  topics.filter(({ feed_ids }) => feed_ids.includes(feedId));

/** The topics of the catalogue nobody of `topics` comes from, by key: the user may rename one. */
export function proposedTopics({ topics, catalogue }: NewsChoices): CatalogueTopic[] {
  const followed = new Set(topics.map(({ key }) => key));
  return catalogue.topics.filter(({ key }) => !followed.has(key));
}

/** The sources proposed for a topic, but those the user has in the general news: they serve none. */
export function offeredFeeds(choices: NewsChoices, key: string | null): CatalogueFeed[] {
  const proposal = choices.catalogue.topics.find((topic) => topic.key === key);
  return (proposal?.feeds ?? []).filter(
    ({ feed_id }) => feedOf(choices, feed_id)?.section !== 'general',
  );
}

/** Whether a source may be tied to a topic; link-only, where the catalogue proposes it (RG-127). */
export function canServe(choices: NewsChoices, feed: NewsFeed, topic: NewsTopic): boolean {
  if (feed.section === 'general') {
    return false;
  }
  return (
    !feed.link_only || offeredFeeds(choices, topic.key).some(({ feed_id }) => feed_id === feed.id)
  );
}

/** What the form of a proposal starts from: its sources, and the keys of those ticked. */
export function followForm(
  choices: NewsChoices,
  proposal: CatalogueTopic,
): { feeds: CatalogueFeed[]; ticked: string[] } {
  const feeds = offeredFeeds(choices, proposal.key);
  const isCut = (feed: CatalogueFeed) => feedOf(choices, feed.feed_id)?.status === 'cut';
  return {
    feeds,
    ticked: feeds.filter((feed) => feed.ticked && !isCut(feed)).map(({ key }) => key),
  };
}

/** A source with its switch: one the user has, or one only proposed. */
export type SourceRow = {
  /** Its own for as long as the screen is open, the user having the source or not. */
  key: string;
  name: string;
  language: string | null;
  /** A few words of the catalogue: « Officiel ». */
  note: string | null;
  /** Null when the user has it not. */
  feed: NewsFeed | null;
  /** Null when the catalogue does not propose it here. */
  proposed: CatalogueFeed | null;
  on: boolean;
};

const rowOf = (
  key: string,
  feed: NewsFeed | null,
  proposed: CatalogueFeed | null,
  tied: boolean,
): SourceRow => ({
  key,
  name: feed?.name ?? proposed?.name ?? '',
  language: feed === null ? (proposed?.language ?? null) : feed.language,
  note: proposed?.note ?? null,
  feed,
  proposed,
  on: tied && feed !== null && feed.status !== 'cut',
});

/** A source proposed, as the user has it or not. */
export const proposedRow = (choices: NewsChoices, offer: CatalogueFeed): SourceRow =>
  rowOf(offer.key, feedOf(choices, offer.feed_id), offer, true);

/**
 * The sources of a topic, then those proposed for it. `shown` holds the keys already on the screen:
 * they keep their place, the ones untied since included.
 */
export function topicRows(
  choices: NewsChoices,
  topic: NewsTopic,
  shown: readonly string[],
): SourceRow[] {
  const offered = offeredFeeds(choices, topic.key);
  const tied = topic.feed_ids.flatMap((id) => feedOf(choices, id) ?? []).sort(byName);
  const rows = new Map<string, SourceRow>();
  for (const feed of tied) {
    const proposed = offered.find(({ feed_id }) => feed_id === feed.id) ?? null;
    const key = proposed?.key ?? `#${feed.id}`;
    rows.set(key, rowOf(key, feed, proposed, true));
  }
  for (const proposed of offered) {
    if (!rows.has(proposed.key)) {
      rows.set(proposed.key, { ...proposedRow(choices, proposed), on: false });
    }
  }
  for (const key of shown) {
    const feed = key.startsWith('#') ? feedOf(choices, Number(key.slice(1))) : null;
    if (feed !== null && !rows.has(key)) {
      rows.set(key, rowOf(key, feed, null, false));
    }
  }
  return [
    ...shown.flatMap((key) => rows.get(key) ?? []),
    ...[...rows.values()].filter(({ key }) => !shown.includes(key)),
  ];
}

/** The general sources by language, those of titles and links apart, then those proposed. */
export function generalGroups(choices: NewsChoices, shown: readonly string[]) {
  const proposed = choices.catalogue.general
    .filter(({ key, feed_id }) => feed_id === null || shown.includes(key))
    .map((offer) => proposedRow(choices, offer));
  const apart = new Set(proposed.map(({ feed }) => feed?.id));
  const feeds = choices.feeds
    .filter(({ id, section }) => section === 'general' && !apart.has(id))
    .sort(byName);
  const read = feeds.filter(({ link_only }) => !link_only);
  return {
    french: read.filter(({ language }) => language === 'fr'),
    english: read.filter(({ language }) => language === 'en'),
    others: read.filter(({ language }) => language !== 'fr' && language !== 'en'),
    linkOnly: feeds.filter(({ link_only }) => link_only),
    proposed,
  };
}

/**
 * The groups of the side « Sources », by the status the server tells: a source may fail for less
 * than a day and still be read. A failing general source is in two of them.
 */
export function sourceGroups(choices: NewsChoices) {
  const feeds = [...choices.feeds].sort(byName);
  const isGeneral = ({ section }: NewsFeed) => section === 'general';
  return {
    failing: feeds.filter(({ status }) => status === 'failing'),
    general: feeds.filter((feed) => isGeneral(feed) && feed.status !== 'cut'),
    used: feeds.filter(
      (feed) => !isGeneral(feed) && (feed.status === 'read' || feed.status === 'silent'),
    ),
    unused: feeds.filter(({ status }) => status === 'unused'),
    cut: feeds.filter(({ status }) => status === 'cut'),
  };
}

// What an answered change does to the choices shown. The next read of the server replaces it.

/** The state of the sources that gain or lose their last topic. */
function restated(choices: NewsChoices): NewsChoices {
  const used = new Set(choices.topics.flatMap(({ feed_ids }) => feed_ids));
  return {
    ...choices,
    feeds: choices.feeds.map((feed) => {
      if (feed.section === 'general' || feed.status === 'cut') {
        return feed;
      }
      if (!used.has(feed.id)) {
        return { ...feed, status: 'unused' };
      }
      return feed.status === 'unused' ? { ...feed, status: 'read' } : feed;
    }),
  };
}

const turnedOn = (feeds: NewsFeed[], ids: readonly number[]): NewsFeed[] =>
  feeds.map((feed) =>
    feed.status === 'cut' && ids.includes(feed.id) ? { ...feed, status: 'read' } : feed,
  );

/** A topic followed, whose sources are then read again, or changed. */
export function addTopic(
  choices: NewsChoices,
  topic: NewsTopic,
  { follows }: { follows: boolean },
): NewsChoices {
  const known = choices.topics.some(({ id }) => id === topic.id);
  return restated({
    ...choices,
    feeds: follows ? turnedOn(choices.feeds, topic.feed_ids) : choices.feeds,
    topics: known
      ? choices.topics.map((former) => (former.id === topic.id ? topic : former))
      : [...choices.topics, topic],
  });
}

export function stopTopic(choices: NewsChoices, topicId: number): NewsChoices {
  return restated({ ...choices, topics: choices.topics.filter(({ id }) => id !== topicId) });
}

export type Link = { topicId: number; feedId: number; linked: boolean };

/** Tying a source that was cut has it read again. */
export function linkFeed(choices: NewsChoices, { topicId, feedId, linked }: Link): NewsChoices {
  return restated({
    ...choices,
    feeds: linked ? turnedOn(choices.feeds, [feedId]) : choices.feeds,
    topics: choices.topics.map((topic) => {
      if (topic.id !== topicId) {
        return topic;
      }
      const others = topic.feed_ids.filter((id) => id !== feedId);
      return { ...topic, feed_ids: linked ? [...others, feedId] : others };
    }),
  });
}

type Kept = { feed: NewsFeed; topicIds?: readonly number[]; catalogueKey?: string };

/** A source as the server has just answered it, added with its topics or changed. */
export function keepFeed(
  choices: NewsChoices,
  { feed, topicIds = [], catalogueKey }: Kept,
): NewsChoices {
  const named = (offers: CatalogueFeed[]) =>
    offers.map((offer) => (offer.key === catalogueKey ? { ...offer, feed_id: feed.id } : offer));
  const known = choices.feeds.some(({ id }) => id === feed.id);
  return {
    ...choices,
    feeds: known
      ? choices.feeds.map((former) => (former.id === feed.id ? feed : former))
      : [...choices.feeds, feed],
    topics: choices.topics.map((topic) =>
      topicIds.includes(topic.id) && !topic.feed_ids.includes(feed.id)
        ? { ...topic, feed_ids: [...topic.feed_ids, feed.id] }
        : topic,
    ),
    catalogue: {
      topics: choices.catalogue.topics.map((topic) => ({ ...topic, feeds: named(topic.feeds) })),
      general: named(choices.catalogue.general),
    },
  };
}
