// The lines and the parts of an edition that come and leave, with the real engine of Reanimated
// (fluid-changes design D3).
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text, View } from 'react-native';

import type { FakeView } from '@/testing/press';
import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import { movements } from '@/ui/motion/movements';
import { RevealScope, usePlaceInPage, useReveals, type Reveals } from '@/ui/motion/Reveal';
import { useScrollPosition } from '@/ui/motion/scroll';

import { PartFold } from './PartFold';
import { StoryRows, useRaise } from './StoryRows';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
  jest
    .spyOn((View as unknown as { prototype: FakeView }).prototype, 'getBoundingClientRect')
    .mockReturnValue({ x: 0, y: 0, width: 300, height: 90 } as never);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

describe('The lines of a section', () => {
  let raise: (over: boolean) => void;
  function Line({ name }: { name: string }) {
    const own = useRaise();
    return <Text onPress={() => (raise = own)}>{name}</Text>;
  }
  const section = (names: string[], still = false) => (
    <StoryRows still={still}>
      {names.map((name) => (
        <Line key={name} name={name} />
      ))}
    </StoryRows>
  );
  const drawn = () => screen.getAllByText(/./, hidden).map(({ props }) => String(props.children));
  const heights = () =>
    screen
      .getAllByTestId('story-fold', hidden)
      .map((line) => (drawnStyle(line) as { height?: number | string }).height);

  test('one that is dismissed folds in its place, unread at once, then is gone', async () => {
    const { rerender } = await render(section(['a', 'b', 'c']));
    await rerender(section(['a', 'c']));

    expect(screen.queryByText('b')).toBeNull();
    await pass(80);
    expect(drawn()).toEqual(['a', 'b', 'c']);
    expect(heights()).toEqual(['auto', expect.any(Number), 'auto']);
    await pass(movements.fold.duration + 50);
    expect(drawn()).toEqual(['a', 'c']);
  });

  test('under its open cards, one leaves and another comes at once', async () => {
    const { rerender } = await render(section(['a', 'b'], true));
    await rerender(section(['b', 'c'], true));

    expect(drawn()).toEqual(['b', 'c']);
    expect(heights()).toEqual(['auto', 'auto']);
  });

  test('a line can come over those beside it, whose outline it would hide', async () => {
    await render(section(['a', 'b']));
    await fireEvent.press(screen.getByText('b'));
    await act(async () => raise(true));

    expect(
      screen
        .getAllByTestId('story-line', hidden)
        .map(({ props }) => StyleSheet.flatten(props.style)?.zIndex),
    ).toEqual([undefined, 1]);
  });
});

test('What unfolds in a page still knows how far down it is', async () => {
  let reveals: Reveals;
  let place: ReturnType<typeof usePlaceInPage>;
  function Part() {
    const own = usePlaceInPage();
    return (
      <View
        testID="part"
        onLayout={(event) => {
          place = own;
          own.onLayout?.(event);
        }}
      />
    );
  }
  function Page({ open }: { open: boolean }) {
    const scope = useReveals(useScrollPosition());
    return (
      <RevealScope value={scope}>
        <View testID="page" onLayout={() => (reveals = scope)} />
        <PartFold open={open}>
          <Part />
        </PartFold>
      </RevealScope>
    );
  }
  const layOut = (testID: string, y: number) =>
    fireEvent(screen.getByTestId(testID), 'layout', {
      nativeEvent: { layout: { x: 0, y, width: 400, height: 72 } },
    });
  const { rerender } = await render(<Page open={false} />);
  await layOut('page', 0);
  await act(async () => reveals.measure({ top: 0, height: 800, under: 90 }));

  await rerender(<Page open />);
  await layOut('part', 30);
  await layOut('fold', 200);
  expect(place!.top.get()).toBe(230);

  // Something above it folds.
  await layOut('fold', 140);
  expect(place!.top.get()).toBe(170);
});
