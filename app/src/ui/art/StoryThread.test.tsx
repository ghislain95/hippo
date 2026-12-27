// The thread of a followed event (news-screens design D1), on the real engine of Reanimated: what is inked,
// where its dots are, and its ink drawn once.
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { INKED_STEP } from '@/ui/motion/movements';
import tokens from '@/ui/theme/tokens.json';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { StoryThread } from './StoryThread';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const styleOf = (testID: string) =>
  drawnStyle(screen.getByTestId(testID, hidden)) as Record<string, unknown>;
const lefts = () =>
  screen
    .getAllByTestId('story-thread-dot', hidden)
    .map((dot) =>
      Math.round((parseFloat(String((drawnStyle(dot) as { left?: string }).left)) * 14) / 100),
    );

/** How far the ink is drawn, 0 to 1; its content must slide by as much, the other way. */
function drawn(): number {
  const [frame, content] = ['story-thread-frame', 'story-thread-content'].map((part) => {
    const [step] = styleOf(part).transform as [{ translateX: string }];
    expect(step.translateX).toMatch(/^-?[\d.]+%$/);
    return parseFloat(step.translateX) / 100;
  }) as [number, number];
  expect(frame).toBeCloseTo(-content, 5);
  return 1 + frame;
}

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

const Thread = ({ arrives = true, order = 0 }: { arrives?: boolean; order?: number }) => (
  <EntranceScope plays={arrives}>
    <StoryThread tip={5} dots={[0, 1, 4, 5]} marked ink="accent" order={order} />
  </EntranceScope>
);

beforeEach(() => {
  resetReducedMotion();
  jest.useFakeTimers();
});

afterEach(() => jest.useRealTimers());

describe('Each story shows its mornings on a thread of ink', () => {
  test('the ink goes to its tip, with a dot at each of its steps', async () => {
    await render(<Thread arrives={false} />);

    expect(parseFloat(String(styleOf('story-thread-ink').width))).toBeCloseTo((5 / 14) * 100, 5);
    expect(lefts()).toEqual([0, 1, 4, 5]);
    expect(screen.getAllByTestId('story-thread-ring', hidden)).toHaveLength(1);
    expect(styleOf('story-thread-ring').borderColor).toBe(tokens.colors.light.accent);
    // Silent: its card says what it shows.
    expect(screen.queryByTestId('story-thread')).toBeNull();
  });

  test('a story of one morning has its dot and no ink', async () => {
    await render(<StoryThread tip={0} dots={[0]} marked={false} ink="textMuted" />);

    expect(screen.queryByTestId('story-thread-ink', hidden)).toBeNull();
    expect(lefts()).toEqual([0]);
    expect(screen.queryByTestId('story-thread-ring', hidden)).toBeNull();
  });

  test('The ink is drawn once, from its left end, each a little after the one above', async () => {
    const { rerender } = await render(<Thread order={2} />);
    expect(drawn()).toBe(0);
    await pass(2 * INKED_STEP - 20);
    expect(drawn()).toBe(0);
    await pass(300);
    expect(drawn()).toBeGreaterThan(0);
    expect(drawn()).toBeLessThan(1);
    await pass(700);
    expect(drawn()).toBe(1);

    await rerender(<Thread order={0} />);
    await pass(100);
    expect(drawn()).toBe(1);
  });

  test('where nothing enters, the ink is whole from the first image', async () => {
    await render(<Thread arrives={false} />);
    expect(drawn()).toBe(1);
  });

  test('The threads are there with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    // Known by the app before this page.
    const Known = () => <Text>{useReducedMotion() ? 'reduced' : 'full'}</Text>;
    const { rerender } = await render(<Known />);
    await pass(20);
    expect(screen.getByText('reduced')).toBeTruthy();

    await rerender(
      <>
        <Known />
        <Thread />
      </>,
    );
    expect(drawn()).toBe(1);
    await pass(400);
    expect(drawn()).toBe(1);
  });
});
