// A fake server of GET /api/stats, apart from the writes (settings design D3): Aujourd'hui and
// Réglages read the statistics on their own, so their requests never take a write's scripted
// answer. Imported by tests only.
import type { components } from '@/api/schema.gen';

import { requestSignal } from './requestSignal';

export type Stats = components['schemas']['Stats'];

/** Budget not reached, empty queue, nothing spent of a 5 $ budget. */
export const DEFAULT_STATS: Stats = {
  items_by_status: { queued: 0, extracted: 0, submitted: 0, analyzed: 0, failed: 0 },
  queue_size: 0,
  failed_count: 0,
  month_cost_usd: 0,
  monthly_budget_usd: 5,
  budget_reached: false,
};

/** The default statistics with some fields changed. */
export function aStats(overrides: Partial<Stats> = {}): Stats {
  return { ...DEFAULT_STATS, ...overrides };
}

export type StatsAnswer =
  /** 200 with these statistics. */
  | { kind: 'stats'; stats: Stats }
  /** A problem+json with this status. */
  | { kind: 'problem'; status: number }
  /** The network fails at once. */
  | { kind: 'noAnswer' }
  /** The server never answers; only cancelling the request ends it. */
  | { kind: 'never' };

export const statsAnswers = {
  stats: (overrides: Partial<Stats> = {}): StatsAnswer => ({
    kind: 'stats',
    stats: aStats(overrides),
  }),
  problem: (status: number): StatsAnswer => ({ kind: 'problem', status }),
  noAnswer: (): StatsAnswer => ({ kind: 'noAnswer' }),
  never: (): StatsAnswer => ({ kind: 'never' }),
};

export type SeenStatsRequest = { authorization: string | null; aborted: boolean };

/** Answers every statistics request with `answer`, until the test changes it. */
export class FakeStats {
  readonly requests: SeenStatsRequest[] = [];
  answer: StatsAnswer = statsAnswers.stats();

  handle(request: Request): Promise<Response> {
    const seen: SeenStatsRequest = {
      authorization: request.headers.get('Authorization'),
      aborted: false,
    };
    this.requests.push(seen);
    const { answer } = this;
    return new Promise((resolve, reject) => {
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
      switch (answer.kind) {
        case 'stats':
          resolve(
            new Response(JSON.stringify(answer.stats), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
          return;
        case 'problem':
          resolve(
            new Response(
              JSON.stringify({ type: 'about:blank', title: 'Problem', status: answer.status }),
              { status: answer.status, headers: { 'Content-Type': 'application/problem+json' } },
            ),
          );
          return;
        case 'noAnswer':
          reject(new TypeError('Network request failed'));
          return;
        case 'never':
          return;
      }
    });
  }
}
