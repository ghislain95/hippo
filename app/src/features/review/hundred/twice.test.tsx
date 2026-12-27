// A finger lifted between the answer and the next drawing, on a « Terminer la revue » that is still on:
// too short an instant for the real cards, so they are drawn here by nothing, and their button is ours.
import { act, screen } from 'expo-router/testing-library';

import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import { settle } from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import { resetSettings } from '@/testing/settings';

import { at, copyWithBlock, sentWrites, showReview } from '../__fixtures__/review';
import { dropCompletionName } from './completionName';

const mockDeck: { onFinish?: () => void } = {};
jest.mock('../ReviewDeck', () => ({
  ReviewDeck: ({ onFinish }: { onFinish: () => void }) => {
    mockDeck.onFinish = onFinish;
    return null;
  },
}));

beforeEach(() => {
  resetSettings();
  dropCompletionName();
});
afterEach(tearDown);

test('a button pressed again before the next drawing completes nothing more', async () => {
  const items = [anItem({ title: 'Helm', analyzed_at: at('02:00') })];
  const app = await showReview(aReview({ items, reviewed_until: at('02:00') }), {
    content: copyWithBlock({ items }),
  });
  app.writes.fallback = () =>
    writeAnswers.ok({
      last_review_at: at('02:00'),
      hundred: sentWrites(app).length > 1 ? null : 100,
    });
  // As it was drawn before the answer.
  const { onFinish } = mockDeck;
  await act(async () => onFinish!());
  await settle(0);
  expect(screen.getByTestId('hundred-moment', { includeHiddenElements: true })).toBeOnTheScreen();

  await act(async () => onFinish!());
  await settle(100);

  expect(sentWrites(app)).toHaveLength(1);
  expect(screen.getByTestId('hundred-moment', { includeHiddenElements: true })).toBeOnTheScreen();
  expect(app.pathname()).toBe('/review');
});
