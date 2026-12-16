// A fake server behind the generated client (testing.md, « Appli »): each request to
// GET /api/sync takes the next scripted answer, recorded with its parameters.
import { createApiClient, type ApiClient } from '@/api/client';
import { requestSignal } from '@/testing/requestSignal';

import type { SyncPage } from './builders';

export const TEST_SERVER_URL = 'http://hippo.test';
export const TEST_TOKEN = 'test-token-0123456789abcdef012345';
export const SYNC_EXPIRED = 'urn:hippo:problem:sync-expired';

export type Answer =
  | { kind: 'page'; page: SyncPage }
  | { kind: 'status'; status: number; problemType?: string }
  /** The network fails at once (no answer). */
  | { kind: 'noAnswer' }
  /** The server never answers; only cancelling the request ends it. */
  | { kind: 'never' }
  /** An answer the test gives later, through `release`. */
  | { kind: 'held'; answer: Promise<Answer> };

export const answers = {
  page: (page: SyncPage): Answer => ({ kind: 'page', page }),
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

export class FakeSyncServer {
  readonly requests: SeenRequest[] = [];
  readonly client: ApiClient;
  /** The highest number of requests in flight at once. */
  maxInFlight = 0;
  /** The answer to a request the script does not cover. */
  fallback: () => Answer = () => answers.status(599);

  private script: Answer[] = [];
  private inFlight = 0;
  private waiters: { count: number; resolve: () => void }[] = [];

  constructor(token: string = TEST_TOKEN) {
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

  /** Resolves once the server has received `count` requests in all. */
  receivedRequests(count: number): Promise<void> {
    if (this.requests.length >= count) {
      return Promise.resolve();
    }
    return new Promise((resolve) => this.waiters.push({ count, resolve }));
  }

  private handle(request: Request): Promise<Response> {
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
    this.inFlight += 1;
    this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
    const scripted = this.script.shift() ?? this.fallback();

    const response = new Promise<Response>((resolve, reject) => {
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
        } else if (answer.kind === 'page' || answer.kind === 'status') {
          resolve(responseOf(answer));
        }
      });
    });
    const done = () => {
      this.inFlight -= 1;
    };
    response.then(done, done);
    for (const waiter of this.waiters.filter((w) => this.requests.length >= w.count)) {
      waiter.resolve();
    }
    this.waiters = this.waiters.filter((w) => this.requests.length < w.count);
    return response;
  }
}

async function settle(answer: Answer): Promise<Answer> {
  return answer.kind === 'held' ? settle(await answer.answer) : answer;
}

function responseOf(answer: Extract<Answer, { kind: 'page' | 'status' }>): Response {
  if (answer.kind === 'page') {
    return new Response(JSON.stringify(answer.page), {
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
