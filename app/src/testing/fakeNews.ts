// A fake server of /api/news: it holds the choices of a user and changes them as the contract says,
// so that a screen shows what the server answers and not what the test scripts. A scripted answer
// (`answer`, `hold`) is taken first, whatever the request. Imported by tests only.
import {
  addTopic,
  feedOf,
  keepFeed,
  linkFeed,
  stopTopic,
  topicOf,
  topicsUsing,
  type FoundFeed,
  type NewsChoices,
  type NewsFeed,
} from '@/features/news/choices';
import type { components } from '@/api/schema.gen';

import { FakeWrites, writeAnswers, type SeenWrite, type WriteAnswer } from './fakeWrites';

type Schemas = components['schemas'];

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
  found: FoundFeed | null = null;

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
    const [, root, topicId, , linkedId] =
      /^\/api\/news\/(topics|feeds)(?:\/(\w+))?(?:\/(feeds|retry))?(?:\/(\d+))?$/.exec(path) ?? [];
    const id = Number(topicId);
    switch (`${method} ${root ?? ''}${topicId === undefined ? '' : '/'}`) {
      case 'GET ':
        return writeAnswers.ok(this.choices);
      case 'POST topics':
        return this.follow(body as Schemas['TopicFollow']);
      case 'PATCH topics/': {
        const topic = topicOf(this.choices, id);
        if (topic === null) {
          return writeAnswers.problem(404);
        }
        const changed = { ...topic, ...(body as Schemas['TopicPatch']) };
        this.choices = addTopic(this.choices, changed, { follows: false });
        return writeAnswers.ok(changed);
      }
      case 'PUT topics/':
        this.choices = linkFeed(this.choices, {
          topicId: id,
          feedId: Number(linkedId),
          linked: true,
        });
        return writeAnswers.noContent();
      case 'DELETE topics/':
        this.choices =
          linkedId === undefined
            ? stopTopic(this.choices, id)
            : linkFeed(this.choices, { topicId: id, feedId: Number(linkedId), linked: false });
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

  private feedFrom(name: string, overrides: Partial<NewsFeed>): NewsFeed {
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

  private take(catalogueKey: string, section: NewsFeed['section'], topicIds: number[] = []) {
    const { topics, general } = this.choices.catalogue;
    const offer = [...topics.flatMap(({ feeds }) => feeds), ...general].find(
      ({ key }) => key === catalogueKey,
    );
    const feed = this.feedFrom(offer?.name ?? catalogueKey, {
      section,
      site: offer?.site,
      language: offer?.language ?? null,
    });
    this.choices = keepFeed(this.choices, { feed, topicIds, catalogueKey });
    return feed;
  }

  private follow({ key, name, text, feed_ids, catalogue_feeds }: Schemas['TopicFollow']) {
    const added = catalogue_feeds.map((feed) => this.take(feed, 'tech').id);
    const topic = {
      id: this.nextId(),
      key: key ?? null,
      name,
      text,
      feed_ids: [...feed_ids, ...added],
    };
    this.choices = addTopic(this.choices, topic, { follows: true });
    return writeAnswers.created(topic);
  }

  private add({ url, catalogue_feed, section, topic_ids }: Schemas['FeedAdd']) {
    if (catalogue_feed !== undefined) {
      return writeAnswers.created(this.take(catalogue_feed, section, topic_ids));
    }
    const { found } = this;
    const feed = this.feedFrom(found?.name ?? 'Source', {
      section,
      url,
      site: found?.site,
      language: found?.language ?? null,
      link_only: found?.link_only ?? false,
    });
    this.choices = keepFeed(this.choices, { feed, topicIds: topic_ids });
    return writeAnswers.created(feed);
  }

  /** The source changed, with the status the server would give it. */
  private change(id: number, changes: Partial<NewsFeed>, active = true): WriteAnswer {
    const former = feedOf(this.choices, id);
    if (former === null) {
      return writeAnswers.problem(404);
    }
    const isUsed = former.section === 'general' || topicsUsing(this.choices, id).length > 0;
    const feed: NewsFeed = {
      ...former,
      ...changes,
      status: !active ? 'cut' : isUsed ? 'read' : 'unused',
    };
    this.choices = keepFeed(this.choices, { feed });
    return writeAnswers.ok(feed);
  }
}
