// The scroll of iOS as the tests play it, on the real engine of Reanimated: sideways and up and down.
import { render, screen } from '@testing-library/react-native';
import { useRef } from 'react';
import type { ScrollViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { useFollowedScroll, useParallax } from '@/ui/motion/scroll';

import { drawnStyle } from './motion';
import { followNativeScroll } from './nativeScroll';

jest.unmock('react-native-reanimated');

/** Something that goes exactly as far as its scroll view. */
function Followed({ testID, horizontal = false }: { testID: string; horizontal?: boolean }) {
  const own = useRef<ScrollViewInstance | null>(null);
  const { ref, position } = useFollowedScroll(own);
  return (
    <Animated.ScrollView ref={ref} horizontal={horizontal}>
      <Animated.View testID={testID} style={useParallax(position, 1)} />
    </Animated.ScrollView>
  );
}

const placeOf = (testID: string) =>
  drawnStyle(screen.getByTestId(testID)).transform?.[0]?.translateY;

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('cards scrolled sideways move what follows them, and nothing of the card that scrolls', async () => {
  const scroll = followNativeScroll();
  await render(
    <>
      <Followed testID="cards" horizontal />
      <Followed testID="card" />
    </>,
  );
  expect(['cards', 'card'].map(placeOf)).toEqual([0, 0]);

  await scroll({ x: 370 });
  expect(['cards', 'card'].map(placeOf)).toEqual([370, 0]);
  await scroll(120);
  expect(['cards', 'card'].map(placeOf)).toEqual([370, 120]);
  await scroll({ x: 0 });
  expect(['cards', 'card'].map(placeOf)).toEqual([0, 120]);
});

test('one that nothing follows that way is said', async () => {
  const scroll = followNativeScroll();
  await render(<Followed testID="card" />);

  await expect(scroll({ x: 370 })).rejects.toThrow('Nothing follows a scroll view');
});
