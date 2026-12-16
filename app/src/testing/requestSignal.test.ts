import { READ_TIMEOUT_MS, bounded } from '@/api/bounded';

import { FakeStats, statsAnswers } from './fakeStats';

// Typed here: the app declares no types of Node.
const v8 = jest.requireActual<{ setFlagsFromString(flag: string): void }>('node:v8');
const vm = jest.requireActual<{ runInNewContext(code: string): () => void }>('node:vm');

/** Runs the garbage collector, which Node exposes behind a flag only. */
function collectGarbage(): void {
  v8.setFlagsFromString('--expose-gc');
  vm.runInNewContext('gc')();
  // Off again: the next test files of this worker see no global `gc`.
  v8.setFlagsFromString('--no-expose-gc');
}

const nextTurn = () => new Promise<void>((resolve) => setImmediate(resolve));

test('a request without answer is aborted even after a garbage collection', async () => {
  const stats = new FakeStats();
  stats.answer = statsAnswers.never();
  const screen = new AbortController();
  const answer = bounded(screen.signal, READ_TIMEOUT_MS, (signal) =>
    stats.handle(new Request('http://127.0.0.1/api/stats', { signal })),
  );
  const refused = expect(answer).rejects.toThrow('The request was aborted');

  await nextTurn();
  collectGarbage();
  await nextTurn();
  screen.abort();

  await refused;
  expect(stats.requests.map((request) => request.aborted)).toEqual([true]);
});
