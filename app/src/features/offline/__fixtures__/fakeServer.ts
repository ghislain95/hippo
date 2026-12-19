// A fake server behind the generated client (testing.md, « Appli »): each request to
// GET /api/sync takes the next scripted answer, recorded with its parameters. The requests about
// the editions, the shopping list, the followed events and the swipe setting are answered by their
// path and recorded apart (news-today design D4, shopping-list design D3, news-follow design D13,
// edition-redesign design D13).
import { createApiClient, type ApiClient } from '@/api/client';
import type { components } from '@/api/schema.gen';
import { requestSignal } from '@/testing/requestSignal';

import {
  followHeadOf,
  headOf,
  type Edition,
  type Follow,
  type ShoppingLine,
  type SyncPage,
} from './builders';

export const TEST_SERVER_URL = 'http://hippo.test';
export const TEST_TOKEN = 'test-token-0123456789abcdef012345';
export const SYNC_EXPIRED = 'urn:hippo:problem:sync-expired';

export type Answer =
  | { kind: 'page'; page: SyncPage }
  /** Any other body answered `200`, out of the contract too. */
  | { kind: 'json'; body: unknown }
  /** A `200` that is not JSON, as a proxy may answer. */
  | { kind: 'text'; text: string }
  | { kind: 'status'; status: number; problemType?: string }
  /** The network fails at once (no answer). */
  | { kind: 'noAnswer' }
  /** The server never answers; only cancelling the request ends it. */
  | { kind: 'never' }
  /** An answer the test gives later, through `release`. */
  | { kind: 'held'; answer: Promise<Answer> };

export const answers = {
  page: (page: SyncPage): Answer => ({ kind: 'page', page }),
  json: (body: unknown): Answer => ({ kind: 'json', body }),
  text: (text: string): Answer => ({ kind: 'text', text }),
  status: (status: number, problemType?: string): Answer => ({
    kind: 'status',
    status,
    problemType,
  }),
  expired: (): Answer => ({ kind: 'status', status: 410, problemType: SYNC_EXPIRED }),
  noAnswer: (): Answer => ({ kind: 'noAnswer' }),
  never: (): Answer => ({ kind: 'never' }),
};

export type SeenRequest = {
  path: string;
  syncToken: string | null;
  cursor: string | null;
  limit: string | null;
  authorization: string | null;
  aborted: boolean;
};

export type Held = { answer: Answer; release: (answer: Answer) => void };

/** The requests a fake server received, in order. */
class RequestLog {
  readonly requests: SeenRequest[] = [];
  private waiters: { count: number; resolve: () => void }[] = [];

  /** Resolves once the server has received `count` requests in all. */
  receivedRequests(count: number): Promise<void> {
    if (this.requests.length >= count) {
      return Promise.resolve();
    }
    return new Promise((resolve) => this.waiters.push({ count, resolve }));
  }

  protected record(request: Request): SeenRequest {
    const url = new URL(request.url);
    const seen: SeenRequest = {
      path: url.pathname,
      syncToken: url.searchParams.get('sync_token'),
      cursor: url.searchParams.get('cursor'),
      limit: url.searchParams.get('limit'),
      authorization: request.headers.get('Authorization'),
      aborted: false,
    };
    this.requests.push(seen);
    for (const waiter of this.waiters.filter((w) => this.requests.length >= w.count)) {
      waiter.resolve();
    }
    this.waiters = this.waiters.filter((w) => this.requests.length < w.count);
    return seen;
  }
}

const EDITIONS_PATH = '/api/editions';

/** GET /api/editions and GET /api/editions/{date}: those of `kept`, none by default. */
export class FakeEditions extends RequestLog {
  /** The editions of the server, in any order; a test changes them between two syncs. */
  kept: Edition[] = [];
  /**
   * The proposals of less room the list answers (dismiss-learns design D7); null leaves them out of
   * the list, as a server older than them answers.
   */
  lessProposals: components['schemas']['LessProposal'][] | null = [];
  private readonly script = new Map<string, Answer[]>();

  /** Scripts the next answers to the list, or to an edition by its date, before those of `kept`. */
  answer(to: 'list' | Edition['date'], ...next: Answer[]): this {
    const path = to === 'list' ? EDITIONS_PATH : `${EDITIONS_PATH}/${to}`;
    this.script.set(path, [...(this.script.get(path) ?? []), ...next]);
    return this;
  }

  /** The days asked one by one, in order. */
  get daysAsked(): string[] {
    return this.requests
      .filter(({ path }) => path !== EDITIONS_PATH)
      .map(({ path }) => path.slice(EDITIONS_PATH.length + 1));
  }

  /** How many times the list was asked. */
  get listsAsked(): number {
    return this.requests.filter(({ path }) => path === EDITIONS_PATH).length;
  }

  handle(request: Request): Promise<Response> {
    const seen = this.record(request);
    return respond(request, seen, this.script.get(seen.path)?.shift() ?? this.keptAt(seen.path));
  }

  private keptAt(path: string): Answer {
    if (path === EDITIONS_PATH) {
      const latestFirst = this.kept.toSorted((a, b) => b.date.localeCompare(a.date));
      const editions = latestFirst.map(headOf);
      return answers.json(
        this.lessProposals === null
          ? { editions }
          : { editions, less_proposals: this.lessProposals },
      );
    }
    const edition = this.kept.find(({ date }) => path === `${EDITIONS_PATH}/${date}`);
    return edition === undefined ? answers.status(404) : answers.json(edition);
  }
}

const SHOPPING_PATH = '/api/shopping-list';

/** GET /api/shopping-list: the lines of `kept`, or `404` without any, as an older server answers. */
export class FakeShoppingList extends RequestLog {
  /** The list of the server; a test changes it between two syncs. */
  kept: ShoppingLine[] | null = null;
  private readonly script: Answer[] = [];

  /** Scripts the next answers, before those of `kept`. */
  answer(...next: Answer[]): this {
    this.script.push(...next);
    return this;
  }

  handle(request: Request): Promise<Response> {
    const kept = this.kept === null ? answers.status(404) : answers.json({ lines: this.kept });
    return respond(request, this.record(request), this.script.shift() ?? kept);
  }
}

const FOLLOWS_PATH = '/api/follows';

/**
 * GET /api/follows and GET /api/follows/{follow_id}: those of `kept`, their heads in the list and
 * each whole by its identifier; `404` to the list without any, as an older server answers.
 */
export class FakeFollows extends RequestLog {
  /** The followed events of the server, with their threads; a test changes them between syncs. */
  kept: Follow[] | null = null;
  private readonly script = new Map<string, Answer[]>();

  /** Scripts the next answers to the list, or to a followed event by its id, before `kept`. */
  answer(to: 'list' | string, ...next: Answer[]): this {
    const path = to === 'list' ? FOLLOWS_PATH : `${FOLLOWS_PATH}/${to}`;
    this.script.set(path, [...(this.script.get(path) ?? []), ...next]);
    return this;
  }

  /** How many times the list was asked. */
  get listsAsked(): number {
    return this.requests.filter(({ path }) => path === FOLLOWS_PATH).length;
  }

  /** The followed events asked one by one, in order. */
  get threadsAsked(): string[] {
    return this.requests
      .filter(({ path }) => path !== FOLLOWS_PATH)
      .map(({ path }) => path.slice(FOLLOWS_PATH.length + 1));
  }

  handle(request: Request): Promise<Response> {
    const seen = this.record(request);
    return respond(request, seen, this.script.get(seen.path)?.shift() ?? this.keptAt(seen.path));
  }

  private keptAt(path: string): Answer {
    if (this.kept === null) {
      return answers.status(404);
    }
    if (path === FOLLOWS_PATH) {
      return answers.json({ follows: this.kept.map(followHeadOf) });
    }
    const follow = this.kept.find(({ id }) => path === `${FOLLOWS_PATH}/${id}`);
    return follow === undefined ? answers.status(404) : answers.json(follow);
  }
}

const GESTURES_PATH = '/api/news/gestures';
const ITEM_GESTURES_PATH = '/api/item-gestures';

/**
 * GET of a swipe setting (`/api/news/gestures`, `/api/item-gestures`): `kept`, or `404` without
 * any, as an older server answers.
 */
export class FakeGestures<T> extends RequestLog {
  /** The setting of the server; a test changes it between two syncs. */
  kept: T | null = null;
  private readonly script: Answer[] = [];

  /** Scripts the next answers, before `kept`. */
  answer(...next: Answer[]): this {
    this.script.push(...next);
    return this;
  }

  handle(request: Request): Promise<Response> {
    const kept = this.kept === null ? answers.status(404) : answers.json(this.kept);
    return respond(request, this.record(request), this.script.shift() ?? kept);
  }
}

export class FakeSyncServer extends RequestLog {
  readonly client: ApiClient;
  /** Its editions, whose requests are not among `requests`. */
  readonly editions = new FakeEditions();
  /** Its shopping list, whose requests are not among `requests`. */
  readonly shopping = new FakeShoppingList();
  /** Its followed events, whose requests are not among `requests`. */
  readonly follows = new FakeFollows();
  /** Its swipe setting of the editions, whose requests are not among `requests`. */
  readonly gestures = new FakeGestures<components['schemas']['EditionGestures']>();
  /** Its swipe setting of « À lire », whose requests are not among `requests`. */
  readonly itemGestures = new FakeGestures<components['schemas']['ItemGestures']>();
  /** The highest number of requests in flight at once. */
  maxInFlight = 0;
  /** The answer to a request the script does not cover. */
  fallback: () => Answer = () => answers.status(599);

  private script: Answer[] = [];
  private inFlight = 0;

  constructor(token: string = TEST_TOKEN) {
    super();
    this.client = createApiClient({
      baseUrl: TEST_SERVER_URL,
      token,
      fetch: (input) => this.handle(input instanceof Request ? input : new Request(input)),
    });
  }

  /** Scripts the next answers, in order. */
  answer(...next: Answer[]): this {
    this.script.push(...next);
    return this;
  }

  /** An answer held until the test releases it. */
  hold(): Held {
    let release: (answer: Answer) => void = () => undefined;
    const answer = new Promise<Answer>((resolve) => {
      release = resolve;
    });
    return { answer: { kind: 'held', answer }, release };
  }

  private handle(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith(EDITIONS_PATH)) {
      return this.editions.handle(request);
    }
    if (pathname === SHOPPING_PATH) {
      return this.shopping.handle(request);
    }
    if (pathname === FOLLOWS_PATH || pathname.startsWith(`${FOLLOWS_PATH}/`)) {
      return this.follows.handle(request);
    }
    if (pathname === GESTURES_PATH) {
      return this.gestures.handle(request);
    }
    if (pathname === ITEM_GESTURES_PATH) {
      return this.itemGestures.handle(request);
    }
    const seen = this.record(request);
    this.inFlight += 1;
    this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
    const response = respond(request, seen, this.script.shift() ?? this.fallback());
    const done = () => {
      this.inFlight -= 1;
    };
    response.then(done, done);
    return response;
  }
}

/** Gives `scripted` to a request, unless it is cancelled before. */
function respond(request: Request, seen: SeenRequest, scripted: Answer): Promise<Response> {
  return new Promise<Response>((resolve, reject) => {
    const abort = () => {
      seen.aborted = true;
      const error = new Error('The request was aborted');
      error.name = 'AbortError';
      reject(error);
    };
    const signal = requestSignal(request);
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener('abort', abort);
    void settle(scripted).then((answer) => {
      if (answer.kind === 'noAnswer') {
        reject(new TypeError('Network request failed'));
      } else if (answer.kind !== 'never' && answer.kind !== 'held') {
        resolve(responseOf(answer));
      }
    });
  });
}

async function settle(answer: Answer): Promise<Answer> {
  return answer.kind === 'held' ? settle(await answer.answer) : answer;
}

function responseOf(
  answer: Extract<Answer, { kind: 'page' | 'json' | 'text' | 'status' }>,
): Response {
  if (answer.kind === 'text') {
    return new Response(answer.text, { status: 200, headers: { 'Content-Type': 'text/html' } });
  }
  if (answer.kind !== 'status') {
    return new Response(JSON.stringify(answer.kind === 'page' ? answer.page : answer.body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const problem = {
    type: answer.problemType ?? 'about:blank',
    title: 'Problem',
    status: answer.status,
    detail: 'Problème simulé.',
  };
  return new Response(JSON.stringify(problem), {
    status: answer.status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}
