// A number that rolls to its new value (living-review design D5), on the real engine of Reanimated.
import { act, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';

import { LANDS_MS, movements, ROLL_STEP_MS } from './movements';
import { RollingNumber } from './RollingNumber';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const Place = ({ value, wait }: { value: number; wait?: number }) => (
  <RollingNumber testID="place" value={value} after=" sur 20" wait={wait} />
);

type Host = ReturnType<typeof screen.getByTestId>;

/** How far a digit is from its place, in parts of the height of its line: below it when positive. */
const below = (digit: Host) =>
  Number.parseFloat(String(drawnStyle(digit).transform![0]!.translateY)) / 100;

/** The digits on their way, the units first, `[digit, how far]`: those that leave, those that come. */
const digits = (which: 'leaves' | 'comes') =>
  screen.queryAllByTestId(new RegExp(`^digit-${which}:`), hidden).map((digit): [string, number] => [
    String(digit.props.testID).split(':')[1]!,
    // Without `-0`.
    Math.round(below(digit) * 100) / 100 + 0,
  ]);

/** The digits of the text itself that are not seen, others being over them. */
const unseen = () =>
  screen
    .queryAllByText(/^\d$/)
    .filter((digit) => StyleSheet.flatten(digit.props.style)?.color === 'transparent').length;

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
});

afterEach(() => jest.useRealTimers());

describe('A number rolls to its new value', () => {
  test('Only the digits that change roll', async () => {
    const { rerender } = await render(<Place value={12} />);
    await advance(1_000);
    expect([digits('leaves'), digits('comes')]).toEqual([[], []]);

    await rerender(<Place value={13} />);
    // As it is first drawn: the 2 where it was, the 3 under its line, the 1 of the text itself.
    expect([digits('leaves'), digits('comes'), unseen()]).toEqual([[['2', 0]], [['3', 1]], 1]);
    await advance(100);
    const [[, left]] = digits('leaves') as [[string, number]];
    expect(left).toBeLessThan(0);
    expect(left).toBeGreaterThan(-1);
    await advance(movements.roll.duration);
    expect([digits('leaves'), digits('comes'), unseen()]).toEqual([[], [], 0]);

    // Down this time, the units first.
    await rerender(<Place value={9} />);
    await advance(1_000);
    await rerender(<Place value={10} />);
    expect([digits('leaves'), digits('comes')]).toEqual([
      [['9', 0]],
      [
        ['0', 1],
        ['1', 1],
      ],
    ]);
    await advance(ROLL_STEP_MS - 16);
    const [units, tens] = digits('comes') as [[string, number], [string, number]];
    expect(units[1]).toBeLessThan(1);
    expect(tens).toEqual(['1', 1]);
    await advance(movements.roll.duration + ROLL_STEP_MS + 32);
    expect([digits('leaves'), digits('comes')]).toEqual([[], []]);
  });

  test('with fewer digits, the one that leaves is over the one that comes, not over the text after', async () => {
    const { rerender } = await render(<Place value={10} />);
    await rerender(<Place value={9} />);

    // The text closes up at once: the 1 goes with its place.
    expect([digits('leaves'), digits('comes')]).toEqual([[['0', 0]], [['9', -1]]]);
    const [leaves] = screen.getAllByTestId(/^digit-leaves:/, hidden);
    expect(within(leaves!).getByText('0 sur 20', hidden)).toBeOnTheScreen();
    await advance(movements.roll.duration + 32);
    expect([digits('leaves'), digits('comes'), unseen()]).toEqual([[], [], 0]);
  });

  test('A number is there before it has rolled', async () => {
    const { rerender } = await render(<Place value={9} />);
    expect(screen.getByText('9 sur 20')).toBeVisible();

    await rerender(<Place value={10} />);

    // One text, whole; what rolls over it is silent and takes no touch.
    expect(screen.getByText('10 sur 20')).toBeVisible();
    expect(screen.getAllByText(/sur 20/)).toHaveLength(1);
    const over = screen.getByTestId('rolling-digits', hidden);
    expect(over).toHaveProp('accessibilityElementsHidden', true);
    expect(over).toHaveProp('pointerEvents', 'none');
    // Cut at the edges of its line.
    expect(StyleSheet.flatten(over.props.style)).toMatchObject({ overflow: 'hidden', top: 0 });
  });

  test('A number that changes while it rolls ends at the last value', async () => {
    const { rerender } = await render(<Place value={3} />);
    await rerender(<Place value={4} />);
    await advance(200);

    await rerender(<Place value={5} />);

    expect(screen.getByText('5 sur 20')).toBeVisible();
    expect([digits('leaves'), digits('comes')]).toEqual([[['4', 0]], [['5', 1]]]);
    await advance(movements.roll.duration + 32);
    expect([digits('leaves'), digits('comes'), unseen()]).toEqual([[], [], 0]);
    expect(screen.getByText('5 sur 20')).toBeVisible();
  });

  test('With reduced motion a number changes at once', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const { rerender } = await render(<Place value={3} />);
    await advance(100);

    await rerender(<Place value={4} />);

    expect(screen.getByText('4 sur 20')).toBeVisible();
    expect([digits('leaves'), digits('comes'), unseen()]).toEqual([[], [], 0]);
  });

  test('it waits for what it counts, the number before still seen', async () => {
    const { rerender } = await render(<Place value={3} wait={LANDS_MS} />);
    await rerender(<Place value={4} wait={LANDS_MS} />);

    await advance(LANDS_MS - 16);
    expect([digits('leaves'), digits('comes')]).toEqual([[['3', 0]], [['4', 1]]]);
    await advance(48);
    expect(digits('leaves')[0]![1]).toBeLessThan(0);
    // Not taken away before its end, for having waited.
    await advance(movements.roll.duration - 64);
    expect(digits('comes')).toHaveLength(1);
    await advance(64);
    expect(digits('comes')).toEqual([]);
  });
});
