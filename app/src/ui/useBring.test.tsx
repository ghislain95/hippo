// A view of a page brought in sight by the app (edition-screen, news-cards design D10): what waited for a
// scroll of the user's to enter is at its place first. On the real engine of Reanimated.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useEffect, useRef } from 'react';
import { ScrollView, Text, type ScrollViewInstance } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { drawnStyle } from '@/testing/motion';

import { Reveal, RevealScope, useReveals } from './motion/Reveal';
import { useBring, type Bring } from './useBring';

jest.unmock('react-native-reanimated');

/** 800 points high, 100 of them under its bar and 40 over the home indicator. */
const [PAGE, BAR, HOME] = [800, 100, 40];
const box = (y: number, height: number) => ({ x: 0, y, width: 400, height });

let bring: Bring;

function Page() {
  const screenRef = useRef<ScrollViewInstance>(null);
  const reveals = useReveals(useSharedValue(0));
  const own = useBring(screenRef, reveals.settle);
  useEffect(() => {
    bring = own;
  }, [own]);
  return (
    <RevealScope value={reveals}>
      <ScrollView
        ref={screenRef}
        testID="page"
        onLayout={() => reveals.measure({ top: 0, height: PAGE - BAR - HOME, under: HOME })}
      >
        <Reveal testID="block">
          <Text>Une ligne</Text>
        </Reveal>
      </ScrollView>
    </RevealScope>
  );
}

const block = () => drawnStyle(screen.getByTestId('block'));
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('what waits for a scroll to enter is at its place before the page is brought to it', async () => {
  const prototype = (ScrollView as unknown as { prototype: Record<string, () => unknown> })
    .prototype;
  jest.spyOn(prototype, 'getInnerViewRef').mockReturnValue({
    getBoundingClientRect: () => box(100, 3_000),
  });
  jest.spyOn(prototype, 'getBoundingClientRect').mockReturnValue(box(0, PAGE));
  await render(
    <HeaderHeightContext.Provider value={BAR}>
      <SafeAreaInsetsContext.Provider value={{ top: 0, left: 0, right: 0, bottom: HOME }}>
        <Page />
      </SafeAreaInsetsContext.Provider>
    </HeaderHeightContext.Provider>,
  );
  const scrollTo = jest.spyOn(prototype, 'scrollTo');
  await fireEvent(screen.getByTestId('page'), 'layout', {});
  await fireEvent(screen.getByTestId('block'), 'layout', {
    nativeEvent: { layout: box(1_500, 300) },
  });
  await advance(20);
  expect(block()).toMatchObject({ opacity: 0 });

  await act(async () => bring({ getBoundingClientRect: () => box(1_600, 300) as DOMRect }));
  await advance(20);

  expect(block()).toEqual({ opacity: 1, transform: [{ translateY: 0 }] });
  // In the middle of what shows between the bars, at once.
  expect(scrollTo.mock.calls).toEqual([[{ y: 1_500 + 150 - (BAR + 330), animated: false }]]);
});
