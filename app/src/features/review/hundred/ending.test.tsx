// The end of the moment of a hundredth item (hundredth-item design D6): the review is held as it is told to
// close, which is what one sees while iOS takes the ink away, then starts to move the screen.
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import { press, settle, statusBar, styleOf, topBar, topScrollEdge } from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import { resetSettings, tellSetting } from '@/testing/settings';
import { movements } from '@/ui/motion/movements';
import { INK_GROUND } from '@/ui/onPicture';

import {
  at,
  bottomDone,
  copyWithBlock,
  headerDone,
  passAll,
  showList,
  showReview,
  TITLE,
} from '../__fixtures__/review';
import { dropCompletionName } from './completionName';
import { THERE_MS } from './useMoment';

const mockClose = jest.fn();
jest.mock('@/features/classification/useCloseSheet', () => ({
  ...jest.requireActual<object>('@/features/classification/useCloseSheet'),
  useCloseSheet: () => mockClose,
}));

let mockGlass = true;
jest.mock('expo-glass-effect', () => ({
  ...jest.requireActual<object>('expo-glass-effect'),
  isLiquidGlassAvailable: () => mockGlass,
}));

const hidden = { includeHiddenElements: true };
const [FLOODS, LEAVES] = [movements.flood.duration, movements.sheet.duration];

const items = [
  anItem({ title: 'Helm', analyzed_at: at('02:00') }),
  anItem({ title: 'Tajine', analyzed_at: at('02:00') }),
];
const review = aReview({ items, reviewed_until: at('02:00') });
const content = copyWithBlock({ items });
const done = writeAnswers.ok({ last_review_at: at('02:00'), hundred: 100 });

beforeEach(() => {
  mockClose.mockClear();
  mockGlass = true;
  resetSettings();
  dropCompletionName();
});
afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const moment = () => screen.queryByTestId('hundred-moment', hidden);
const heldInk = () => screen.queryByTestId('review-ink', hidden);

/** From its first card, from the night, or from the list: what each shows, and how it is completed. */
const OPENED = [
  [
    'its first card',
    async () => {
      const app = await showReview(review, { content });
      return { app, done: headerDone()!, seen: () => screen.queryByTestId('review-card') };
    },
  ],
  [
    'the night',
    async () => {
      const app = await showReview(review, { content });
      await passAll();
      await settle(2_000);
      return { app, done: bottomDone()!, seen: () => screen.queryByText('Tout est vu') };
    },
  ],
  [
    'the list',
    async () => {
      const app = await showList(review, { content });
      return { app, done: bottomDone()!, seen: () => screen.queryAllByTestId('review-item')[0] };
    },
  ],
] as const;

describe.each([
  ['', false],
  [', with reduced motion', true],
] as const)('The review is not seen again once the ink is there%s', (_, reduced) => {
  test.each(OPENED)('from %s', async (_from, open) => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);
    const shown = await open();
    await act(async () => tellSetting('reduceMotionChanged', reduced));
    expect(shown.seen()).toBeTruthy();
    expect([topBar('today').hideBackButton, heldInk()]).toEqual([false, null]);

    shown.app.writes.answer(done);
    await fireEvent.press(shown.done);
    await settle(0);
    // Seen around the ink that spreads, or through the one that fades in.
    expect([heldInk(), topBar('today').title]).toEqual([null, TITLE]);

    const inked = () => {
      // Whole, and drawn after all that the review draws.
      const ink = heldInk()!;
      expect(styleOf(ink)).toEqual({ ...StyleSheet.absoluteFill, backgroundColor: INK_GROUND });
      const drawn = ink.parent!.children.map((one) => (typeof one === 'string' ? null : one));
      const place = drawn.findIndex((one) => one?.props.testID === 'review-ink');
      expect(place).toBeGreaterThan(0);
      // The moment itself, over the whole screen, until it is gone.
      expect(drawn.slice(place + 1).map((one) => one?.type)).toEqual(
        moment() === null ? [] : ['Modal'],
      );
      // No finger goes through it, and nothing under it is read.
      expect(ink.props.pointerEvents).toBeUndefined();
      expect(shown.seen()).toBeFalsy();
      expect(screen.queryByTestId('review-screen')).toBeNull();
      // Nor « Terminer », on the page or in the native bar, which is over the ink.
      expect(screen.queryByRole('button', { name: /^Terminer/ })).toBeNull();
      expect(topBar('today')).toMatchObject({ title: '', hideBackButton: true, translucent: true });
      // Under the ink too, « Terminer la revue » stays off.
      for (const button of screen.queryAllByRole('button', { name: /^Terminer/, ...hidden })) {
        expect(button).toBeDisabled();
      }
      expect([statusBar(), topScrollEdge('today')]).toEqual(['light', 'hidden']);
    };
    await settle(FLOODS);
    inked();
    await settle(THERE_MS);
    inked();
    expect(mockClose).not.toHaveBeenCalled();
    await settle(LEAVES);

    // The review is told to close, and stays for as long as iOS needs.
    expect([moment(), mockClose.mock.calls.length]).toEqual([null, 1]);
    for (const wait of [0, 100, 1_000]) {
      await settle(wait);
      inked();
    }
    expect(mockClose).toHaveBeenCalledTimes(1);
  });
});

test('with reduced motion the clock is ivory as soon as the ink, which is whole from the start', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  const app = await showList(review, { content });
  await act(async () => tellSetting('reduceMotionChanged', true));
  expect(statusBar()).toBe('dark');
  app.writes.answer(done);
  await press(bottomDone()!);

  expect(screen.getByTestId('ink-ground', hidden)).toBeOnTheScreen();
  expect([heldInk(), statusBar()]).toEqual([null, 'light']);
});

test('without glass, the native bar is no longer an opaque strip over the ink', async () => {
  mockGlass = false;
  const app = await showList(review, { content });
  expect(topBar('today').translucent).toBe(false);
  app.writes.answer(done);
  await fireEvent.press(bottomDone()!);
  await settle(0);
  expect(topBar('today').translucent).toBe(false);

  await settle(FLOODS);
  expect(topBar('today')).toMatchObject({ translucent: true, backgroundColor: 'transparent' });
});
