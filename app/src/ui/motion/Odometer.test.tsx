// The numbers that roll (living-library design D1), on the real engine of Reanimated.
import { act, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';

import { EntranceScope } from './EntranceScope';
import type { Rolls, Write } from './Odometer';
import { OdometerText } from './OdometerText';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
type Host = ReturnType<typeof screen.getByTestId>;

const asText: Write = (text, style) => (
  <ThemedText size="callout" style={style}>
    {text}
  </ThemedText>
);

type CountProps = Rolls & { count: number; path?: string; arrives?: boolean; write?: Write };

/** « Tech · 12 éléments », on a screen whose number rolls as it comes unless told otherwise. */
const Count = ({ count, path = '', arrives = true, write = asText, ...rolls }: CountProps) => (
  <EntranceScope plays={arrives}>
    <OdometerText text={`${path}${count} éléments`} number={count} write={write} {...rolls} />
  </EntranceScope>
);

const strips = () => screen.getAllByTestId('odometer-strip', hidden);
/** The digit a column shows, between two while it turns. */
const digitOf = (strip: Host) => {
  const [step] = drawnStyle(strip).transform as unknown as [{ translateY: string }];
  expect(step.translateY).toMatch(/^-?[\d.]+%$/);
  return Math.abs(parseFloat(step.translateY)) / 10;
};
const digits = () => strips().map(digitOf);
const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

const reduceMotion = (reduced: boolean) =>
  act(async () =>
    jest.mocked(AccessibilityInfo.addEventListener).mock.calls.forEach(([type, listener]) => {
      if (type === 'reduceMotionChanged') {
        (listener as (reduced: boolean) => void)(reduced);
      }
    }),
  );

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('A number that lives rolls', () => {
  test('Each digit rolls in its column', async () => {
    await render(<Count count={12} />);
    expect(digits()).toEqual([0, 0]);

    // The tens go first, 80 ms ahead.
    await pass(70);
    const [tens, units] = digits();
    expect(tens).toBeGreaterThan(0);
    expect(units).toBe(0);
    await pass(750);
    expect(digits()[0]).toBe(1);
    await pass(100);
    expect(digits()).toEqual([1, 2]);

    // Only the strips move, in a window as high as their digit, and wide enough for any other.
    for (const strip of strips()) {
      const window = StyleSheet.flatten(strip.parent!.props.style);
      expect(window).toMatchObject({ overflow: 'hidden', top: 0, bottom: 0 });
      expect(window.left).toBeLessThan(-20);
      expect(window.right).toBe(window.left);
      expect(strip.parent!.props.jestAnimatedStyle).toBeUndefined();
    }
    expect(within(strips()[0]!).getByText(/^0 1/, hidden).props.children).toBe(
      '0\n1\n2\n3\n4\n5\n6\n7\n8\n9',
    );
  });

  // jest lays nothing out. On the iPhone, a view in the flow of a parent whose height is known is measured
  // within that height: the strip was one line high, and went up by a part of one line instead of ten.
  // Out of the flow with no bottom, its height is that of its text.
  test('a strip is as high as its ten lines, whatever the height of its window', async () => {
    await render(<Count count={48} />);

    expect(strips()).toHaveLength(2);
    for (const strip of strips()) {
      const style = StyleSheet.flatten(strip.props.style) as Record<string, unknown>;
      expect(style).toMatchObject({ position: 'absolute', top: 0, left: 0, right: 0 });
      for (const bound of ['bottom', 'height', 'maxHeight', 'inset', 'insetBlock']) {
        expect(style[bound]).toBeUndefined();
      }
      // Nor does its text cut its own lines.
      const lines = within(strip).getByText(/^0 1/, hidden);
      expect(lines.props.numberOfLines).toBeUndefined();
      const own = StyleSheet.flatten(lines.props.style) as Record<string, unknown>;
      expect([own.height, own.maxHeight, own.flex]).toEqual([undefined, undefined, undefined]);
    }
  });

  test('Only the digits that change roll', async () => {
    await render(<Count count={129} arrives={false} />);
    expect(digits()).toEqual([1, 2, 9]);

    await screen.rerender(<Count count={131} arrives={false} />);
    await pass(200);
    const [hundreds, tens, units] = digits();
    expect(hundreds).toBe(1);
    expect(tens).toBeGreaterThan(2);
    expect(tens).toBeLessThan(3);
    // From 9 to 1, back through the others.
    expect(units).toBeLessThan(9);
    expect(units).toBeGreaterThan(1);

    await pass(1000);
    expect(digits()).toEqual([1, 3, 1]);
  });

  test('A number gains and loses a digit', async () => {
    await render(<Count count={9} arrives={false} />);
    await screen.rerender(<Count count={10} arrives={false} />);
    expect(digits()).toEqual([0, 9]);
    await pass(1000);
    expect(digits()).toEqual([1, 0]);

    await screen.rerender(<Count count={9} arrives={false} />);
    expect(digits()).toHaveLength(1);
    await pass(1000);
    expect(digits()).toEqual([9]);
  });

  test('A number that changes on its way goes on from there', async () => {
    await render(<Count count={8} />);
    await pass(100);
    const [there] = digits();
    expect(there).toBeGreaterThan(2);
    expect(there).toBeLessThan(8);

    await screen.rerender(<Count count={2} />);
    const [after] = digits();
    expect(Math.abs(after! - there!)).toBeLessThan(0.6);
    await pass(1000);
    expect(digits()).toEqual([2]);
  });

  test('VoiceOver reads one text', async () => {
    await render(<Count count={12} path="Tech · " />);

    const count = screen.getByTestId('odometer-text');
    expect(count).toHaveProp('accessible', true);
    expect(count).toHaveAccessibleName('Tech · 12 éléments');
    // The digits that turn are drawn, never read.
    expect(within(count).getByTestId('odometer', hidden)).toHaveProp(
      'accessibilityElementsHidden',
      true,
    );
    // The eye reads the same words, in the same order, the number apart.
    const words = within(count)
      .getAllByText(/^[^\d]*$/, hidden)
      .map((word) => String(word.props.children));
    expect(words.join('')).toBe('Tech\u00a0·\u00a0\u00a0éléments');
  });

  test('A number does not roll with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await reduceMotion(true);
    await render(<Count count={12} wait={300} />);
    expect(digits()).toEqual([1, 2]);

    await screen.rerender(<Count count={47} wait={300} />);
    await pass(1);
    expect(digits()).toEqual([4, 7]);
  });
});

describe('When it rolls', () => {
  test('a number drawn later, or anywhere else, is simply there', async () => {
    await render(<Count count={12} arrives={false} />);
    expect(digits()).toEqual([1, 2]);
    await pass(100);
    expect(digits()).toEqual([1, 2]);
  });

  test('it waits for its turn the first time only', async () => {
    await render(<Count count={3} wait={300} />);
    await pass(290);
    expect(digits()).toEqual([0]);
    await pass(900);
    expect(digits()).toEqual([3]);

    await screen.rerender(<Count count={4} wait={300} />);
    await pass(100);
    expect(digits()[0]).toBeGreaterThan(3.2);
  });

  test('a digit that comes back rolls with the others, without the wait of the first time', async () => {
    await render(<Count count={12} arrives={false} wait={260} />);
    await screen.rerender(<Count count={3} arrives={false} wait={260} />);
    await pass(1000);
    expect(digits()).toEqual([3]);

    // The number it had at first, again.
    await screen.rerender(<Count count={12} arrives={false} wait={260} />);
    expect(digits()).toEqual([0, 3]);
    await pass(70);
    const [tens, units] = digits();
    expect(tens).toBeGreaterThan(0);
    expect(units).toBe(3);
    await pass(900);
    expect(digits()).toEqual([1, 2]);
  });

  test('held, it stays at 0 until it is let go, whatever it becomes meanwhile', async () => {
    await render(<Count count={347} arrives={false} held />);
    await pass(2000);
    expect(digits()).toEqual([0, 0, 0]);
    await screen.rerender(<Count count={348} arrives={false} held />);
    await pass(2000);
    expect(digits()).toEqual([0, 0, 0]);

    await screen.rerender(<Count count={348} arrives={false} />);
    await pass(1100);
    expect(digits()).toEqual([3, 4, 8]);
  });

  test('motion reduced on its way puts it at its number', async () => {
    await render(<Count count={8} />);
    await pass(50);
    await reduceMotion(true);
    expect(digits()).toEqual([8]);
  });
});

test('at rest it has the widths of its text, and a title loses the room of its accents', async () => {
  await render(
    <Count
      count={12}
      arrives={false}
      write={(text, style) => (
        <Title size="heading" style={style}>
          {text}
        </Title>
      )}
    />,
  );
  const [strip] = strips();
  const [room, lines] = [
    within(strip!.parent!.parent!).getAllByText('1', hidden)[0]!,
    within(strip!).getByText(/^0 1/, hidden),
  ].map((text) => StyleSheet.flatten(text!.props.style) as Record<string, unknown>);
  // One is the size of the other, ten times.
  for (const style of [room, lines]) {
    expect(style).toMatchObject({ marginTop: 0, paddingTop: 0 });
  }
  expect(room!.opacity).toBe(0);
  expect([lines!.fontSize, lines!.lineHeight, lines!.fontFamily]).toEqual([
    room!.fontSize,
    room!.lineHeight,
    room!.fontFamily,
  ]);
});
