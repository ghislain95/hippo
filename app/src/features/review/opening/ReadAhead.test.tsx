// The read of the review from the touch on, by a second observer (rising-sea design D4), against the real
// query. What it gives on the app is in `opening.test.tsx`.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { aReview } from '@/testing/review';

import { useReview } from '../useReview';
import { ReadAhead } from './ReadAhead';

type Answer = { data: unknown; response: { ok: boolean; status: number } };

const mockGet = jest.fn<Promise<Answer>, [path: string, options: { signal: AbortSignal }]>();
jest.mock('@/api/client', () => ({
  apiClient: { GET: (...args: Parameters<typeof mockGet>) => mockGet(...args) },
}));
const mockTakeUp = jest.fn();
jest.mock('@/features/offline/usePassedCards', () => ({
  usePassedCards: () => ({ takeUp: mockTakeUp }),
}));
const mockSync = jest.fn();
jest.mock('@/features/offline/useSyncState', () => ({ useRequestSync: () => mockSync }));

function Review() {
  const { read } = useReview();
  return <Text>{read === undefined ? 'wait' : read.kind}</Text>;
}

const client = new QueryClient();
const draw = (what: { ahead: boolean; review: boolean }) => (
  <QueryClientProvider client={client}>
    {what.ahead ? <ReadAhead /> : null}
    {what.review ? <Review /> : null}
  </QueryClientProvider>
);
const settle = () => act(async () => jest.advanceTimersByTimeAsync(10));

/** The server, which answers when it is told to; what became of each request. */
let answers: ((answer: Answer) => void)[] = [];
const answer = async (review = aReview()) => {
  await act(async () => answers.at(-1)!({ data: review, response: { ok: true, status: 200 } }));
  await settle();
};
const aborted = () => mockGet.mock.calls.map(([, { signal }]) => signal.aborted);

beforeEach(() => {
  jest.useFakeTimers();
  answers = [];
  mockTakeUp.mockReset().mockResolvedValue([]);
  mockSync.mockReset().mockResolvedValue(undefined);
  mockGet.mockReset().mockImplementation(
    (_path, { signal }) =>
      new Promise((resolve, reject) => {
        answers.push(resolve);
        signal.addEventListener('abort', () => reject(new Error('aborted')));
      }),
  );
});
afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

test.each([
  ['on its way', false],
  ['done', true],
])('the review that comes on a read %s starts none', async (_, answeredBefore) => {
  await render(draw({ ahead: true, review: false }));
  expect(mockGet.mock.calls.map(([path]) => path)).toEqual(['/api/review']);
  if (answeredBefore) {
    await answer();
  }
  // The sync is the review's, as before.
  expect(mockSync).not.toHaveBeenCalled();

  await screen.rerender(draw({ ahead: true, review: true }));
  expect(screen.getByText(answeredBefore ? 'done' : 'wait')).toBeTruthy();
  expect(mockSync).toHaveBeenCalledTimes(1);
  // The sea falls: the review alone reads.
  await screen.rerender(draw({ ahead: false, review: true }));
  if (!answeredBefore) {
    await answer();
  }

  expect(screen.getByText('done')).toBeTruthy();
  expect([aborted(), mockTakeUp.mock.calls.length]).toEqual([[false], 1]);
});

test('without the review, the read is aborted, and nothing is taken up', async () => {
  await render(draw({ ahead: true, review: false }));
  await screen.rerender(draw({ ahead: false, review: false }));
  await settle();

  expect([aborted(), mockTakeUp.mock.calls.length]).toEqual([[true], 0]);
  expect(client.getQueryCache().getAll()).toEqual([]);
});

test('an answer that no review shows is not kept for the next one', async () => {
  await render(draw({ ahead: true, review: false }));
  await answer();
  await screen.rerender(draw({ ahead: false, review: false }));
  await settle();
  expect(client.getQueryCache().getAll()).toEqual([]);

  await screen.rerender(draw({ ahead: true, review: true }));
  expect(screen.getByText('wait')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledTimes(2);
});
