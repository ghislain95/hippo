// Helpers of the scenarios of following an event (follow-screens, news-follow design D14): a NAS
// that keeps the followed events it is sent, as the contract says, and what the screens draw of
// them. Fictitious titles and media only.
import { act } from 'expo-router/testing-library';

import type { components } from '@/api/schema.gen';
import {
  aFollow,
  anEdition,
  followHeadOf,
  lastPage,
  type Edition,
  type EditionStory,
  type Follow,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { writeAnswers, type SeenWrite, type WriteAnswer } from '@/testing/fakeWrites';
import { aStory, DAY, showEdition, top } from '@/features/edition/__fixtures__/edition';
import { accepts } from '@/features/edition/__fixtures__/keep';
import { press, settle, type App, type AppOptions } from '@/testing/renderApp';

type NewFollow = components['schemas']['NewFollow'];

/** An event of these media, all accepting the AI, of one fact. */
export const anEvent = (title: string, ...media: string[]): EditionStory =>
  aStory(title, { articles: (media.length === 0 ? ['Octet'] : media).map(accepts) });

/** The edition of the day: « Lorme », « Corval » and « Valbrune » in the general news. */
export const anEditionToFollow = (date = DAY, overrides: Partial<Edition> = {}): Edition =>
  anEdition(date, {
    general: [anEvent('Lorme'), anEvent('Corval'), anEvent('Valbrune')],
    tech: [anEvent('Brumal')],
    ...overrides,
  });

/**
 * The NAS of these scenarios: it follows, stops and takes up again as the contract says, marks the
 * events of its editions, lists what it holds to the refresh, and accepts every other write. Out of reach from the launch on with
 * `down`, until `up`.
 */
export class FollowServer {
  readonly follows: Follow[];
  private readonly editions: Edition[];
  private readonly down: boolean;

  constructor({
    follows = [],
    editions = [anEditionToFollow()],
    down = false,
  }: { follows?: Follow[]; editions?: Edition[]; down?: boolean } = {}) {
    this.follows = follows;
    this.editions = editions;
    this.down = down;
  }

  options(): AppOptions {
    return {
      editions: this.editions,
      // The same array: what the NAS changes is what it lists.
      follows: this.follows,
      server: (server) => {
        server.fallback = this.down
          ? () => answers.noAnswer()
          : () => answers.page(lastPage({}, 'T'));
      },
      writes: (writes) => {
        writes.networkOff = this.down;
        writes.fallback = () => this.answer(writes.requests.at(-1));
      },
    };
  }

  private answer(request: SeenWrite | undefined): WriteAnswer {
    const { method, path, body } = request ?? { method: '', path: '', body: null };
    if (method === 'POST' && path === '/api/follows') {
      return this.follow(body as NewFollow);
    }
    const mark = /^\/api\/editions\/([^/]+)\/stories\/(\d+)$/.exec(path);
    if (method === 'PATCH' && mark !== null) {
      return this.mark(mark[1]!, Number(mark[2]), body as { read?: boolean; dismissed?: boolean });
    }
    const follow = this.follows.find(({ id }) => path === `/api/follows/${id}`);
    if (method === 'PATCH' && path.startsWith('/api/follows/')) {
      if (follow === undefined) {
        return writeAnswers.problem(404);
      }
      const { stopped } = body as { stopped: boolean };
      if (!stopped && follow.stopped_at !== null && this.active() >= 10) {
        return writeAnswers.problem(409, 'urn:hippo:problem:news-limit');
      }
      if (stopped !== (follow.stopped_at !== null)) {
        follow.stopped_at = stopped ? '2026-12-16T06:30:00Z' : null;
        follow.stopped_by = stopped ? 'user' : null;
        follow.quiet_mornings = stopped ? follow.quiet_mornings : 0;
      }
      return writeAnswers.ok(followHeadOf(follow));
    }
    return writeAnswers.ok({});
  }

  private follow({ id, date, made_at, section, position }: NewFollow): WriteAnswer {
    const known = this.follows.find(
      (follow) =>
        follow.id === id ||
        (follow.origin.date === date &&
          follow.origin.made_at === made_at &&
          follow.origin.section === section &&
          follow.origin.position === position),
    );
    if (known !== undefined) {
      known.stopped_at = null;
      known.stopped_by = null;
      return writeAnswers.ok(followHeadOf(known));
    }
    const edition = this.editions.find((held) => held.date === date && held.made_at === made_at);
    const story = edition?.[section][position - 1];
    if (story === undefined) {
      return writeAnswers.problem(404);
    }
    if (story.articles.every(({ link_only }) => link_only)) {
      return writeAnswers.problem(409, 'urn:hippo:problem:ai-refused');
    }
    if (this.active() >= 10) {
      return writeAnswers.problem(409, 'urn:hippo:problem:news-limit');
    }
    const { title, sentences, articles } = story;
    const follow = aFollow({
      id,
      origin: { date, made_at, section, position },
      thread: [{ date, title, sentences, articles }],
    });
    this.follows.unshift(follow);
    return writeAnswers.created(followHeadOf(follow));
  }

  /** A mark of an event (edition-reading): the fields sent, dismissed then read. */
  private mark(
    date: string,
    storyId: number,
    { read, dismissed }: { read?: boolean; dismissed?: boolean },
  ): WriteAnswer {
    const state = this.editions
      .find((edition) => edition.date === date)
      ?.story_states.find(({ id }) => id === storyId);
    if (state === undefined) {
      return writeAnswers.problem(404);
    }
    state.read = dismissed === true ? true : (read ?? state.read);
    state.dismissed = dismissed ?? state.dismissed;
    return writeAnswers.ok({ ...state });
  }

  private active(): number {
    return this.follows.filter(({ stopped_at }) => stopped_at === null).length;
  }

  /** The network is back: a sync succeeds, then what waited is sent. */
  async up(app: App): Promise<void> {
    app.writes.networkOff = false;
    app.server.fallback = () => answers.page(lastPage({}, 'T'));
    await sync(app);
  }
}

export async function sync(app: App): Promise<void> {
  await act(() => app.engine.sync());
  await settle();
  await settle();
}

/** The edition of the day on this NAS, Aujourd'hui shown. */
export const showFollowing = (server: FollowServer, options: AppOptions = {}): Promise<App> =>
  showEdition(server.options().editions ?? [], { ...server.options(), ...options });

/** Presses, then lets the gesture, its sending, the sync and the refresh end. */
export async function pressAndWait(element: Parameters<typeof press>[0]): Promise<void> {
  await press(element);
  await settle();
  await settle();
}

/** The gestures on the followed events the NAS received, as `METHOD path body`. */
export const followsSent = (app: App) =>
  app.writes.requests
    .filter(({ path }) => path.startsWith('/api/follows'))
    .map(({ method, path, body }) => ({ method, path, body }));

/** Whether this text is drawn on the screen on top of Aujourd'hui. */
export const shows = (text: string | RegExp) => top().queryAllByText(text).length > 0;

/** A followed event of the NAS whose origin is that event of the edition of `date`. */
export const followOf = (
  date: string,
  position: number,
  overrides: Partial<Follow> = {},
  section: 'general' | 'tech' = 'general',
): Follow =>
  aFollow({
    origin: { date, made_at: `${date}T04:10:00Z`, section, position },
    thread: [
      {
        date,
        title: `Suivie ${position} du ${date}`,
        sentences: [{ text: 'Un fait.', kind: 'fact', sources: [1] }],
        articles: [accepts('Octet')],
      },
    ],
    ...overrides,
  });
