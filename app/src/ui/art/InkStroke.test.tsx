// The stroke of ink under the title of a block (touch-and-depth design D5), on the real engine of
// Reanimated. Where the scroll draws it is proven on the screens (`features/{today,fiche}/titles.test.tsx`).
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useRef, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { resetReducedMotion } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';
import { dotDrawn, strokeDrawn } from '@/testing/title';
import { Reveal, RevealScope, useReveals } from '@/ui/motion/Reveal';
import { useFollowedScroll } from '@/ui/motion/scroll';
import { useMeasuredPage } from '@/ui/motion/usePageEnd';
import { STROKE, STROKE_BOX } from '@/ui/motion/stroke';
import tokens from '@/ui/theme/tokens.json';

import { InkStroke, SelfDrawnStroke, StrokeScope } from './InkStroke';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const stroke = () => screen.getByTestId('ink-stroke', hidden);
const drawn = () => strokeDrawn(stroke());
const dot = () => dotDrawn(stroke());
const image = () => StyleSheet.flatten(screen.getByTestId('stroke-image', hidden).props.style);

/** What shows of the page, how far it is scrolled at its end, and where its part is. */
const [VISIBLE, END, TOP] = [800, 3_000, 1_500];

type PageProps = { scope?: boolean; enters?: boolean; children: ReactNode };

function Page({ scope = true, enters, children }: PageProps) {
  const own = useRef<ScrollViewInstance | null>(null);
  const { ref, position } = useFollowedScroll(own);
  const reveals = useReveals(position);
  const { page, measure } = useMeasuredPage(position);
  return (
    <RevealScope value={reveals} enters={enters}>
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

  // Its title from a tenth above the bottom of what is seen to under a quarter from its top.
  const at = (down: number) => scroll(TOP - down * VISIBLE);
  for (const [down, share, ofDot] of [
    [0.91, 0, 0],
    [0.78, 0.25, 0],
    [0.66, 0.5, 0],
    [0.54, 0.75, 0],
    [0.4, 1, 0.25],
    [0.34, 1, 0.5],
    [0.21, 1, 1],
    [0.1, 1, 1],
    [0.66, 0.5, 0],
    [0.99, 0, 0],
  ] as const) {
    await at(down);
    expect([down, drawn(), dot()]).toEqual([
      down,
      expect.closeTo(share, 10),
      expect.closeTo(ofDot, 10),
    ]);
  }
});

test('it is drawn, and goes back, in a page where nothing enters', async () => {
  await render(<Page enters={false}>{underATitle}</Page>);
  expect([drawn(), dot()]).toEqual([0, 0]);
  await layOut();

  for (const [down, share] of [
    [0.99, 0],
    [0.66, 0.5],
    [0.1, 1],
    [0.66, 0.5],
    [0.99, 0],
    [0.66, 0.5],
  ] as const) {
    await scroll(TOP - down * VISIBLE);
    expect([down, drawn()]).toEqual([down, expect.closeTo(share, 10)]);
  }
  expect(screen.getByTestId('part').props.jestAnimatedStyle).toBeUndefined();
});

test('it is of the ink of the thread, right under its title', async () => {
  await render(<InkStroke />);

  const { width, height, under, dot: point } = STROKE;
  expect(image()).toMatchObject({ tintColor: tokens.colors.light.accent, width, height });
  expect(StyleSheet.flatten(stroke().props.style)).toEqual({ ...STROKE_BOX, marginTop: under });
  // A round dot of the same ink, after the wave, where its drawing says.
  expect(StyleSheet.flatten(screen.getByTestId('stroke-dot', hidden).props.style)).toMatchObject({
    position: 'absolute',
    left: point.x - point.radius,
    top: point.y - point.radius,
    width: 2 * point.radius,
    height: 2 * point.radius,
    borderRadius: point.radius,
    backgroundColor: tokens.colors.light.accent,
  });
});

test('the dot is never cut by what draws the wave', async () => {
  await render(<Page>{underATitle}</Page>);

  for (
    let view = screen.getByTestId('stroke-dot', hidden).parent;
    view !== null;
    view = view.parent
  ) {
    expect(StyleSheet.flatten(view.props.style)?.overflow).not.toBe('hidden');
    if (view === stroke()) {
      return;
    }
  }
  throw new Error('The dot is not in the stroke');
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
    expect([name, drawn(), dot()]).toEqual([name, null, null]);
    await screen.unmount();
  }
});

test('it waits for the measure of its page, then is where its title is', async () => {
  await render(<Page>{underATitle}</Page>);
  const seen = [drawn(), dot()];
  await scroll(TOP - 0.4 * VISIBLE);
  seen.push(drawn(), dot());

  await layOut();
  expect(seen).toEqual([0, 0, 0, 0]);
  expect(drawn()).toBe(1);
  expect(dot()).toBeCloseTo(0.25, 10);
});

test('a block that comes in a page already measured never shows it whole, then back', async () => {
  await render(<Page>{null}</Page>);
  await fireEvent(screen.getByTestId('page'), 'layout', {});
  await scroll(TOP - 0.4 * VISIBLE);

  await screen.rerender(<Page>{underATitle}</Page>);
  const seen = [drawn(), dot()];
  await act(async () => jest.advanceTimersByTime(16));
  seen.push(drawn(), dot());
  // As soon as iOS lays it out, it is where its title is.
  await layOut();
  expect(seen).toEqual([0, 0, 0, 0]);
  expect(drawn()).toBe(1);
  expect(dot()).toBeCloseTo(0.25, 10);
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
  expect([drawn(), dot()]).toEqual([null, null]);
  await reduce(false);
  expect([drawn(), dot()]).toEqual([0, 0]);
});

describe('a stroke that draws itself, in « Pas à pas »', () => {
  const transitionOf = (testID: string) =>
    StyleSheet.flatten(screen.getByTestId(testID, hidden).props.jestInlineStyle) as Record<
      string,
      unknown
    >;

  test('its wave takes 360 ms, and its dot the last part of them', async () => {
    await render(<SelfDrawnStroke there={false} />);
    expect(dot()).toBe(0);
    await screen.rerender(<SelfDrawnStroke there />);

    expect(dot()).toBe(1);
    expect(transitionOf('unrolled')).toMatchObject({ transitionDuration: 360 });
    const { transitionDuration, transitionDelay } = transitionOf('stroke-dot');
    expect(Number(transitionDelay) + Number(transitionDuration)).toBe(360);
    expect(Number(transitionDelay)).toBeGreaterThan(180);
  });

  test('with reduced motion it is whole at once', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await render(<SelfDrawnStroke there={false} />);
    await act(async () => jest.advanceTimersByTime(20));
    await screen.rerender(<SelfDrawnStroke there />);

    expect(dot()).toBe(1);
    for (const testID of ['unrolled', 'stroke-dot']) {
      expect(transitionOf(testID)?.transitionDuration).toBeUndefined();
    }
  });
});
