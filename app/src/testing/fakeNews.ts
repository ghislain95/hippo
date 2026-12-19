// A fake server of /api/news: it holds the choices of a user and changes them as the contract says,
// so that a screen shows what the server answers and not what the test scripts. A scripted answer
// (`answer`, `hold`) is taken first, whatever the request. Its rules are its own, never those of
// `features/news/choices`: the app applies these to what it shows, and a mistake in them has to be
// seen. Imported by tests only.
import type { components } from '@/api/schema.gen';

import { FakeWrites, writeAnswers, type SeenWrite, type WriteAnswer } from './fakeWrites';

type Schemas = components['schemas'];
type NewsChoices = Schemas['NewsChoices'];
type NewsFeed = Schemas['NewsFeed'];
type NewsTopic = Schemas['NewsTopic'];

export const problem = (status: number, slug: string, detail?: string): WriteAnswer =>
  writeAnswers.problem(status, `urn:hippo:problem:${slug}`, detail);

export class FakeNews extends FakeWrites {
  choices: NewsChoices = {
    topics: [],
    feeds: [],
    catalogue: { topics: [], general: [] },
    editions_cost_usd: 0,
    editions_cap_usd: 1.5,
  };
  /** What the next search finds. */
  found: Schemas['FoundFeed'] | null = null;
  /** The swipe setting of the editions, changed whole by `PUT /api/news/gestures`. */
  gestures: Schemas['EditionGestures'] = { right: 'read', left: 'dismiss' };

  private lastId = 1000;

  constructor() {
    super();
    this.fallback = (seen) => this.serve(seen);
  }

  /** The requests that change something or look for a feed, in order. */
  sent(): [method: string, path: string, body: unknown][] {
    return this.requests
      .filter(({ method }) => method !== 'GET')
      .map(({ method, path, body }) => [method, path, body]);
  }

  private serve({ method, path, body }: SeenWrite): WriteAnswer {
    if (path === '/api/news/gestures') {
      if (method === 'PUT') {
        this.gestures = body as Schemas['EditionGestures'];
      }
      return method === 'PUT' || method === 'GET'
        ? writeAnswers.ok(this.gestures)
        : writeAnswers.problem(405);
    }
    const [, root, topicId, , linkedId] =
      /^\/api\/news\/(topics|feeds)(?:\/(\w+))?(?:\/(feeds|retry))?(?:\/(\d+))?$/.exec(path) ?? [];
    const id = Number(topicId);
    switch (`${method} ${root ?? ''}${topicId === undefined ? '' : '/'}`) {
      case 'GET ':
        return writeAnswers.ok(this.choices);
      case 'POST topics':
        return this.follow(body as Schemas['TopicFollow']);
      case 'PATCH topics/':
        return this.editTopic(id, body as Schemas['TopicPatch']);
      case 'PUT topics/':
        return this.link(id, Number(linkedId), true);
      case 'DELETE topics/':
        if (linkedId !== undefined) {
          return this.link(id, Number(linkedId), false);
        }
        if (!this.choices.topics.some((topic) => topic.id === id)) {
          return writeAnswers.problem(404);
        }
        this.save({ topics: this.choices.topics.filter((topic) => topic.id !== id) });
        return writeAnswers.noContent();
      case 'POST feeds':
        return this.add(body as Schemas['FeedAdd']);
      case 'POST feeds/':
        if (topicId === 'lookup') {
          return this.found === null ? problem(409, 'no-feed') : writeAnswers.ok(this.found);
        }
        return this.change(id, { failing_since: null, failure: null, last_attempt_at: null });
      case 'PATCH feeds/': {
        const { active, address } = body as Schemas['FeedPatch'];
        if (address !== undefined) {
          const cleared = { failing_since: null, failure: null, last_attempt_at: null };
          return this.change(id, { url: address, ...cleared });
        }
        return this.change(id, {}, active);
      }
      default:
        return writeAnswers.problem(404);
    }
  }

  private nextId = () => (this.lastId += 1);

  /** The choices changed, each source that is not cut being read when something uses it. */
  private save(changes: Partial<NewsChoices>): void {
    const next = { ...this.choices, ...changes };
    const used = next.topics.flatMap(({ feed_ids }) => feed_ids);
    const feeds = next.feeds.map((feed): NewsFeed => {
      if (feed.status === 'cut') {
        return feed;
      }
      const isUsed = feed.section === 'general' || used.includes(feed.id);
      const status = feed.status === 'unused' ? 'read' : feed.status;
      return { ...feed, status: isUsed ? status : 'unused' };
    });
    this.choices = { ...next, feeds };
  }

  private editTopic(id: number, changes: Schemas['TopicPatch']): WriteAnswer {
    const former = this.choices.topics.find((topic) => topic.id === id);
    if (former === undefined) {
      return writeAnswers.problem(404);
    }
    // `decline_less` records a refusal on the server; the topic answered does not carry it.
    const { decline_less: _declined, ...kept } = changes;
    const topic = { ...former, ...kept };
    this.save({ topics: this.choices.topics.map((other) => (other === former ? topic : other)) });
    return writeAnswers.ok(topic);
  }

  private link(topicId: number, feedId: number, linked: boolean): WriteAnswer {
    const { topics, feeds } = this.choices;
    if (!topics.some(({ id }) => id === topicId) || !feeds.some(({ id }) => id === feedId)) {
      return writeAnswers.problem(404);
    }
    this.save({
      topics: topics.map((topic): NewsTopic => {
        if (topic.id !== topicId) {
          return topic;
        }
        const others = topic.feed_ids.filter((id) => id !== feedId);
        return { ...topic, feed_ids: linked ? [...others, feedId] : others };
      }),
      feeds: linked ? this.readAgain([feedId]) : feeds,
    });
    return writeAnswers.noContent();
  }

  /** The sources, those of `ids` that were cut being read within 15 minutes. */
  private readAgain(ids: number[]): NewsFeed[] {
    return this.choices.feeds.map((feed) =>
      ids.includes(feed.id) && feed.status === 'cut'
        ? { ...feed, status: 'read', last_attempt_at: null }
        : feed,
    );
  }

  private newFeed(name: string, overrides: Partial<NewsFeed>): NewsFeed {
    return {
      id: this.nextId(),
      name,
      media: name,
      site: 'site.example.com',
      url: 'https://site.example.com/feed',
      section: 'tech',
      language: 'fr',
      link_only: false,
      status: 'read',
      articles_per_week: 0,
      retained: 0,
      last_article_at: null,
      last_success_at: null,
      last_attempt_at: null,
      failing_since: null,
      failure: null,
      ...overrides,
    };
  }

  /** Gives a source of the catalogue to the user, who has it from then on. */
  private take(key: string, section: NewsFeed['section']): NewsFeed {
    const { topics, general } = this.choices.catalogue;
    const offer = [...topics.flatMap((topic) => topic.feeds), ...general].find(
      (other) => other.key === key,
    );
    const feed = this.newFeed(offer?.name ?? key, {
      section,
      site: offer?.site ?? '',
      language: offer?.language ?? null,
    });
    const held = (offers: Schemas['CatalogueFeed'][]) =>
      offers.map((other) => (other.key === key ? { ...other, feed_id: feed.id } : other));
    this.choices = {
      ...this.choices,
      feeds: [...this.choices.feeds, feed],
      catalogue: {
        topics: topics.map((topic) => ({ ...topic, feeds: held(topic.feeds) })),
        general: held(general),
      },
    };
    return feed;
  }

  private follow({ key, name, text, feed_ids, catalogue_feeds }: Schemas['TopicFollow']) {
    const added = catalogue_feeds.map((feed) => this.take(feed, 'tech').id);
    const topic: NewsTopic = {
      id: this.nextId(),
      key: key ?? null,
      name,
      text,
      weight: 'normal',
      feed_ids: [...feed_ids, ...added],
    };
    this.save({ topics: [...this.choices.topics, topic], feeds: this.readAgain(feed_ids) });
    return writeAnswers.created(topic);
  }

  private add({ url, catalogue_feed, section, topic_ids }: Schemas['FeedAdd']): WriteAnswer {
    if (!topic_ids.every((id) => this.choices.topics.some((topic) => topic.id === id))) {
      return problem(400, 'unknown-topic', "Le thème choisi n'existe pas.");
    }
    if (this.choices.feeds.some((feed) => feed.url === url)) {
      return problem(409, 'already-followed', 'Cette source est déjà dans la veille.');
    }
    const { found } = this;
    let feed: NewsFeed;
    if (catalogue_feed === undefined) {
      feed = this.newFeed(found?.name ?? 'Source', {
        section,
        url,
        site: found?.site ?? '',
        language: found?.language ?? null,
        link_only: found?.link_only ?? false,
      });
      this.choices = { ...this.choices, feeds: [...this.choices.feeds, feed] };
    } else {
      feed = this.take(catalogue_feed, section);
    }
    this.save({
      topics: this.choices.topics.map((topic) =>
        topic_ids.includes(topic.id) ? { ...topic, feed_ids: [...topic.feed_ids, feed.id] } : topic,
      ),
    });
    return writeAnswers.created(feed);
  }

  /** The source changed, with the status the server would give it. */
  private change(id: number, changes: Partial<NewsFeed>, active = true): WriteAnswer {
    if (!this.choices.feeds.some((feed) => feed.id === id)) {
      return writeAnswers.problem(404);
    }
    this.save({
      feeds: this.choices.feeds.map((feed): NewsFeed => {
        if (feed.id !== id) {
          return feed;
        }
        const changed = { ...feed, ...changes };
        if (!active) {
          return { ...changed, status: 'cut' };
        }
        // Turned on, it is asked within 15 minutes; one that failed still does until then.
        const isFailing = changed.failing_since !== null;
        return { ...changed, status: isFailing ? 'failing' : 'read', last_attempt_at: null };
      }),
    });
    return writeAnswers.ok(this.choices.feeds.find((feed) => feed.id === id));
  }
}
