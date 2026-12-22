// The scroll position a screen shares (motion-foundation design D5), on the real engine of
// Reanimated.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';
import Animated from 'react-native-reanimated';

import { drawnStyle } from '@/testing/motion';
import { Screen } from '@/ui/Screen';

import { useParallax, useScrollPosition } from './scroll';

jest.unmock('react-native-reanimated');

/** A screen, and a drawing outside it that follows it by a quarter. */
function Scene({ from }: { from?: number }) {
  const position = useScrollPosition();
  const follows = useParallax(position, 0.25, from);
  return (
    <>
      <Animated.View testID="follower" style={follows} />
      <Screen testID="screen" position={position}>
        <Text>Contenu</Text>
      </Screen>
    </>
  );
}

const scrollTo = async (y: number) => {
  await fireEvent.scroll(screen.getByTestId('screen'), {
    nativeEvent: { contentOffset: { x: 0, y } },
  });
  await act(async () => jest.advanceTimersByTime(50));
};
const movedBy = (y: number) => ({ transform: [{ translateY: y }] });

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(() => jest.useRealTimers());

describe('What follows the scroll moves with it', () => {
  test('A drawing follows the scroll by its share', async () => {
    await render(<Scene />);
    expect(drawnStyle(screen.getByTestId('follower'))).toEqual(movedBy(0));

    await scrollTo(200);
    expect(drawnStyle(screen.getByTestId('follower'))).toEqual(movedBy(50));

    await scrollTo(0);
    expect(drawnStyle(screen.getByTestId('follower'))).toEqual(movedBy(0));
  });

  test('Under a native bar, a drawing is at rest at the top of the screen', async () => {
    await render(<Scene from={-100} />);

    await scrollTo(-100);
    expect(drawnStyle(screen.getByTestId('follower'))).toEqual(movedBy(0));

    await scrollTo(100);
    expect(drawnStyle(screen.getByTestId('follower'))).toEqual(movedBy(50));
  });
});

describe('Nothing moves with reduced motion', () => {
  test('A drawing that follows the scroll stays still with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await render(<Scene />);

    await scrollTo(200);

    expect(drawnStyle(screen.getByTestId('follower'))).toEqual(movedBy(0));
  });
});
