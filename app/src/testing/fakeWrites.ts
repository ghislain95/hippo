// A fake server of the writes behind the generated client (explore design D15): each
// request to /api/… takes the next scripted answer and is recorded with its method, path, parsed
// body and token. The native upload of an image reaches the same server (`receiveUpload`), in the
// same script and the same record. Imported by tests only.
import { createApiClient, type ApiClient } from '@/api/client';
import { TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';

import type { NativeUpload, NativeUploadAnswer } from './fakeFileSystem';
import { requestSignal } from './requestSignal';

export type WriteAnswer =
  /** A status with a JSON body (none for 204). */
  | { kind: 'json'; status: number; body?: unknown }
  /** A problem+json; `detail` is left out when undefined. */
  | { kind: 'problem'; status: number; type: string; detail?: string }
  /** A body that is not JSON, as a proxy may answer. */
  | { kind: 'text'; status: number; text: string }
  /** The network fails at once (no answer). */
  | { kind: 'noAnswer' }
  /** The server never answers; only cancelling the request ends it. */
  | { kind: 'never' }
  /** An answer the test gives later, through `release`. */
  | { kind: 'held'; answer: Promise<WriteAnswer> };

export const writeAnswers = {
  ok: (body: unknown): WriteAnswer => ({ kind: 'json', status: 200, body }),
  created: (body: unknown): WriteAnswer => ({ kind: 'json', status: 201, body }),
  noContent: (): WriteAnswer => ({ kind: 'json', status: 204 }),
  problem: (status: number, type = 'about:blank', detail?: string): WriteAnswer => ({
    kind: 'problem',
    status,
    type,
    detail,
  }),
  text: (status: number, text: string): WriteAnswer => ({ kind: 'text', status, text }),
  noAnswer: (): WriteAnswer => ({ kind: 'noAnswer' }),
  never: (): WriteAnswer => ({ kind: 'never' }),
};

export type SeenWrite = {
  method: string;
  path: string;
  /** What follows the path, decoded; undefined without any. */
  query?: Record<string, string>;
  /**
   * The body parsed as JSON, null without one; for an upload, its text parts and its file
   * (`name`, `type`, `bytes`) under the name of its part.
   */
  body: unknown;
  authorization: string | null;
  /** The name of a completed review (`Completion-Id`, RG-153); undefined without any. */
  completionId?: string;
  aborted: boolean;
};

export class FakeWrites {
  readonly requests: SeenWrite[] = [];
  /** The JSON bodies received, as they were written, in order. */
  readonly jsonTexts: string[] = [];
  /** The app's client to this server, reached with the token given at construction. */
  readonly client: ApiClient;
  /** The answer to a request the script does not cover. */
  fallback: (seen: SeenWrite) => WriteAnswer = () => writeAnswers.problem(599);
  /**
   * Without network (« without network » in the specs): every request rejects at once, before
   * reaching the server, which records none and keeps its script.
   */
  networkOff = false;

  private script: WriteAnswer[] = [];
  private waiters: { count: number; resolve: () => void }[] = [];

  constructor(token: string = TEST_TOKEN) {
    this.client = createApiClient({
      baseUrl: TEST_SERVER_URL,
      token,
      fetch: (input) => this.handle(input instanceof Request ? input : new Request(input)),
    });
  }

  /** Scripts the next answers, in order. */
  answer(...next: WriteAnswer[]): this {
    this.script.push(...next);
    return this;
  }

  /** An answer held until the test releases it. */
  hold(): { answer: WriteAnswer; release: (answer: WriteAnswer) => void } {
    let release: (answer: WriteAnswer) => void = () => undefined;
    const answer = new Promise<WriteAnswer>((resolve) => {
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

  /** Answers one request of the app. */
  async handle(request: Request): Promise<Response> {
    if (this.networkOff) {
      throw new TypeError('Network request failed');
    }
    const text = await request.text();
    if (text !== '') {
      this.jsonTexts.push(text);
    }
    const { pathname, searchParams } = new URL(request.url);
    return this.receive(
      {
        method: request.method,
        path: pathname,
        query: searchParams.size === 0 ? undefined : Object.fromEntries(searchParams),
        body: text === '' ? null : (JSON.parse(text) as unknown),
        authorization: request.headers.get('Authorization'),
        completionId: request.headers.get('Completion-Id') ?? undefined,
        aborted: false,
      },
      requestSignal(request),
    );
  }

  /** Answers one native upload of the app (`answerUploadsWith`). */
  receiveUpload = async (upload: NativeUpload): Promise<NativeUploadAnswer> => {
    if (this.networkOff) {
      throw new Error('UnableToUpload: the network connection was lost');
    }
    const { field, ...file } = upload.file;
    const response = await this.receive(
      {
        method: upload.method,
        path: new URL(upload.url).pathname,
        body: { ...upload.fields, [field]: file },
        authorization: upload.headers.Authorization ?? null,
        aborted: false,
      },
      upload.signal,
    );
    return { status: response.status, body: await response.text(), headers: {} };
  };

  /** Records a request and gives it the next answer. */
  private receive(seen: SeenWrite, signal: AbortSignal | undefined): Promise<Response> {
    this.requests.push(seen);
    const scripted = this.script.shift() ?? this.fallback(seen);
    for (const waiter of this.waiters.filter((w) => this.requests.length >= w.count)) {
      waiter.resolve();
    }
    this.waiters = this.waiters.filter((w) => this.requests.length < w.count);

    return new Promise<Response>((resolve, reject) => {
      const abort = () => {
        seen.aborted = true;
        const error = new Error('The request was aborted');
        error.name = 'AbortError';
        reject(error);
      };
      if (signal?.aborted) {
        abort();
        return;
      }
      signal?.addEventListener('abort', abort);
      void settle(scripted).then((answer) => {
        if (answer.kind === 'noAnswer') {
          reject(new TypeError('Network request failed'));
        } else if (answer.kind !== 'never' && answer.kind !== 'held') {
          resolve(responseOf(answer));
        }
      });
    });
  }
}

async function settle(answer: WriteAnswer): Promise<WriteAnswer> {
  return answer.kind === 'held' ? settle(await answer.answer) : answer;
}

function responseOf(answer: Extract<WriteAnswer, { kind: 'json' | 'problem' | 'text' }>): Response {
  switch (answer.kind) {
    case 'json':
      return answer.status === 204 || answer.body === undefined
        ? new Response(null, { status: answer.status })
        : new Response(JSON.stringify(answer.body), {
            status: answer.status,
            headers: { 'Content-Type': 'application/json' },
          });
    case 'problem':
      return new Response(
        JSON.stringify({
          type: answer.type,
          title: 'Problem',
          status: answer.status,
          ...(answer.detail === undefined ? {} : { detail: answer.detail }),
        }),
        { status: answer.status, headers: { 'Content-Type': 'application/problem+json' } },
      );
    case 'text':
      return new Response(answer.text, {
        status: answer.status,
        headers: { 'Content-Type': 'text/html' },
      });
  }
}
