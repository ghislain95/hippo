// The stroke of ink under the title of a block (touch-and-depth design D5), on the real engine of
// Reanimated. Where the scroll draws it is proven on the screens (`features/{today,fiche}/titles.test.tsx`).
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useRef, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { resetReducedMotion } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';
import { strokeDrawn } from '@/testing/title';
import { Reveal, RevealScope, useReveals } from '@/ui/motion/Reveal';
import { useFollowedScroll } from '@/ui/motion/scroll';
import { useMeasuredPage } from '@/ui/motion/usePageEnd';
import tokens from '@/ui/theme/tokens.json';

import { InkStroke, StrokeScope } from './InkStroke';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const stroke = () => screen.getByTestId('ink-stroke', hidden);
const drawn = () => strokeDrawn(stroke());
const image = () => StyleSheet.flatten(screen.getByTestId('stroke-image', hidden).props.style);

/** What shows of the page, how far it is scrolled at its end, and where its part is. */
const [VISIBLE, END, TOP] = [800, 3_000, 1_500];

function Page({ scope = true, children }: { scope?: boolean; children: ReactNode }) {
  const own = useRef<ScrollViewInstance | null>(null);
  const { ref, position } = useFollowedScroll(own);
  const reveals = useReveals(position);
  const { page, measure } = useMeasuredPage(position);
  return (
    <RevealScope value={reveals}>
      <StrokeScope page={scope ? page : null}>
        <Animated.ScrollView
          ref={ref}
          testID="page"
          onLayout={() => {
            reveals.measure({ top: 0, height: VISIBLE, under: 0 });
            measure({ visible: VISIBLE, between: VISIBLE, content: END + VISIBLE });
          }}
        >
          {children}
        </Animated.ScrollView>
      </StrokeScope>
    </RevealScope>
  );
}

const underATitle = (
  <Reveal testID="part">
    <Text>Contexte</Text>
    <InkStroke />
  </Reveal>
);

async function layOut(): Promise<void> {
  await fireEvent(screen.getByTestId('page'), 'layout', {});
  await fireEvent(screen.getByTestId('part'), 'layout', {
    nativeEvent: { layout: { x: 0, y: TOP, width: 400, height: 300 } },
  });
  await act(async () => jest.advanceTimersByTime(20));
}

let scroll: ReturnType<typeof followNativeScroll>;

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
  scroll = followNativeScroll();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('it is drawn from its left end as its title goes up, and goes back with it', async () => {
  await render(<Page>{underATitle}</Page>);
  await layOut();
  expect(drawn()).toBe(0);

  // Its title from the bottom of what is seen to three quarters of it.
  const at = (down: number) => scroll(TOP - down * VISIBLE);
  for (const [down, share] of [
    [0.98, 0],
    [0.91, 0.25],
    [0.85, 0.5],
    [0.79, 0.75],
    [0.72, 1],
    [0.1, 1],
    [0.85, 0.5],
    [0.99, 0],
  ] as const) {
    await at(down);
    expect(drawn()).toBeCloseTo(share, 10);
  }
});

test('it is of the ink of the thread, 74 points by 9, right under its title', async () => {
  await render(<InkStroke />);

  expect(image().tintColor).toBe(tokens.colors.light.accent);
  expect(StyleSheet.flatten(stroke().props.style)).toEqual({ width: 74, height: 9, marginTop: 4 });
});

test('it is whole and nothing moves it outside a screen that draws it', async () => {
  for (const [name, still] of Object.entries({
    alone: <InkStroke />,
    'in a screen that draws none': <Page scope={false}>{underATitle}</Page>,
    'in no part': (
      <Page>
        <InkStroke />
      </Page>
    ),
  })) {
    await render(<View key={name}>{still}</View>);
    expect([name, drawn()]).toEqual([name, null]);
    await screen.unmount();
  }
});

test('it waits for the measure of its page, then is where its title is', async () => {
  await render(<Page>{underATitle}</Page>);
  const seen = [drawn()];
  await scroll(TOP - 0.91 * VISIBLE);
  seen.push(drawn());

  await layOut();
  expect(seen).toEqual([0, 0]);
  expect(drawn()).toBeCloseTo(0.25, 10);
});

test('a block that comes in a page already measured never shows it whole, then back', async () => {
  await render(<Page>{null}</Page>);
  await fireEvent(screen.getByTestId('page'), 'layout', {});
  await scroll(TOP - 0.91 * VISIBLE);

  await screen.rerender(<Page>{underATitle}</Page>);
  const seen = [drawn()];
  await act(async () => jest.advanceTimersByTime(16));
  seen.push(drawn());
  // As soon as iOS lays it out, it is where its title is.
  await layOut();
  expect(seen).toEqual([0, 0]);
  expect(drawn()).toBeCloseTo(0.25, 10);
});

test('with reduced motion it is whole at once, followed while the app runs', async () => {
  await render(<Page>{underATitle}</Page>);
  await layOut();
  const reduce = (reduced: boolean) =>
    act(async () => {
      jest.mocked(AccessibilityInfo.addEventListener).mock.calls.forEach(([type, listener]) => {
        if (type === 'reduceMotionChanged') {
          (listener as (value: boolean) => void)(reduced);
        }
      });
      jest.advanceTimersByTime(20);
    });

  await reduce(true);
  expect(drawn()).toBeNull();
  await reduce(false);
  expect(drawn()).toBe(0);
});
