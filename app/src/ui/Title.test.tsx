// The titles of the app, and how one rises from behind its line (touch-and-depth design D4), on the real
// engine of Reanimated. jest plays no CSS animation: what is checked is the one a title is given.
import { act, render, screen } from '@testing-library/react-native';
import { Profiler, useRef, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Dimensions,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import { aroundTitle, titleBelow, titleOpening } from '@/testing/title';

import { EntranceScope } from './motion/EntranceScope';
import { movements } from './motion/movements';
import { Reveal, RevealScope, useReveals } from './motion/Reveal';
import { useFollowedScroll } from './motion/scroll';
import { themeFor } from './theme/theme';
import { Title } from './Title';

jest.unmock('react-native-reanimated');

const { fonts, titleSizes, colors } = themeFor('light');
const window = Dimensions.get('window');
const setFontScale = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale } }));

const TITLE = 'Été à Évian';
const text = () => screen.getByText(TITLE);
const drawn = () => StyleSheet.flatten(text().props.style) as Record<string, unknown>;

/** Where a part can enter: a screen that is scrolled, none of it laid out. */
function Page({ children }: { children: ReactNode }) {
  const own = useRef<ScrollViewInstance | null>(null);
  const { ref, position } = useFollowedScroll(own);
  return (
    <RevealScope value={useReveals(position)}>
      <Animated.ScrollView ref={ref}>{children}</Animated.ScrollView>
    </RevealScope>
  );
}

/** A title that rises when the screen opens, one that does with its part, and one that does both. */
const RISING = {
  opening: (
    <EntranceScope>
      <Title size="heading" rises="opening" accessibilityRole="header">
        {TITLE}
      </Title>
    </EntranceScope>
  ),
  part: (
    <Page>
      <Reveal>
        <Title size="heading" rises="part" accessibilityRole="header">
          {TITLE}
        </Title>
      </Reveal>
    </Page>
  ),
  both: (
    <Page>
      <Reveal>
        <EntranceScope>
          <Title size="heading" rises="opening" accessibilityRole="header">
            {TITLE}
          </Title>
        </EntranceScope>
      </Reveal>
    </Page>
  ),
};
const rising = Object.values(RISING);
const AT_ITS_PLACE = [{ translateY: '0.00%' }];

/** iOS tells that the setting has changed. */
const reduceMotion = (reduced: boolean) =>
  act(async () =>
    jest.mocked(AccessibilityInfo.addEventListener).mock.calls.forEach(([type, listener]) => {
      if (type === 'reduceMotionChanged') {
        (listener as (value: boolean) => void)(reduced);
      }
    }),
  );

beforeEach(() => {
  resetReducedMotion();
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
});
afterEach(() => setFontScale(window.fontScale));

describe('Titles are in the title font', () => {
  test('A title without its font is still a bold title', async () => {
    for (const size of ['display', 'heading', 'subheading', 'body'] as const) {
      await render(<Title size={size}>{TITLE}</Title>);

      // The family missing, iOS writes in its own font at this weight (RCTFontUtils.mm).
      expect(drawn()).toMatchObject({
        fontFamily: fonts.title,
        fontWeight: '700',
        fontSize: titleSizes[size],
        color: colors.text,
      });
    }
    // What a whole screen is about, alone on it: over the large title of a tab.
    expect(titleSizes.display).toBeGreaterThan(titleSizes.large);
  });

  // The baseline of a line shorter than the font is 0.31 of the size above its bottom, and É is
  // 0.95 high: 0.11 of it is above the line.
  test.each([1, 1.353, 3.571])(
    'the accent of a capital has its room above the first line, at %s',
    async (scale) => {
      await setFontScale(scale);
      await render(<Title size="heading">{TITLE}</Title>);

      const { fontSize, lineHeight, paddingTop, marginTop } = drawn() as Record<string, number>;
      const size = fontSize! * scale;
      // iOS multiplies a line height by the text size itself, not a padding.
      expect(paddingTop! + lineHeight! * scale).toBeGreaterThanOrEqual((0.95 + 0.31) * size - 1e-6);
      // Taken back: the title stands where it would without it.
      expect(marginTop).toBe(-paddingTop!);
    },
  );
});

describe('The title of a block rises from behind its line', () => {
  test('A title is one text, there before it has risen', async () => {
    for (const title of rising) {
      await render(title);

      // VoiceOver and a long press meet one element, whole: neither words apart, nor a second title.
      expect(screen.getAllByRole('header')).toEqual([text()]);
      expect(text().children).toEqual([TITLE]);
      expect(aroundTitle(text()).length).toBeGreaterThan(1);
      await screen.unmount();
    }
  });

  test('A title whose movement does not start is at its place', async () => {
    for (const title of rising) {
      await render(title);
      const around = aroundTitle(text());
      expect(around.length).toBeGreaterThan(1);

      // What a view has of its own is what is seen when Reanimated plays nothing.
      for (const view of around) {
        const { opacity, transform } = drawnStyle(view);
        expect(opacity).toBeUndefined();
        expect(transform ?? AT_ITS_PLACE).toEqual(AT_ITS_PLACE);
      }
      await screen.unmount();
    }
  });

  test('A title that rises keeps its accents and its place', async () => {
    for (const scale of [1, 3.571]) {
      await setFontScale(scale);
      await render(<Title size="heading">{TITLE}</Title>);
      const { marginTop, ...still } = drawn();
      await screen.unmount();

      for (const title of rising) {
        await render(title);
        const [frame, ...movers] = aroundTitle(text()).toReversed();

        // The frame is around the text with the room of its accents, and stands where it would.
        expect(StyleSheet.flatten(frame!.props.style)).toEqual({ overflow: 'hidden', marginTop });
        expect(drawn()).toEqual(still);
        // Nothing between the two makes one higher than the other.
        for (const view of movers) {
          expect(Object.keys(StyleSheet.flatten(view.props.style) ?? {})).not.toContainEqual(
            expect.stringMatching(/height|padding|margin/i),
          );
        }
        await screen.unmount();
      }
    }
  });

  test('at the opening it goes up by its height, once, and leaves nothing behind it', async () => {
    await render(RISING.opening);

    expect(titleOpening(text())).toEqual({
      animationName: {
        from: { transform: [{ translateY: '100%' }] },
        to: { transform: [{ translateY: '0%' }] },
      },
      animationDuration: 520,
      animationTimingFunction: cubicBezier(...movements.titleRise.curve),
      animationDelay: 0,
      animationFillMode: 'backwards',
    });
  });

  test('it can wait behind its line for what covers it to leave', async () => {
    await render(
      <EntranceScope>
        <Title size="heading" rises="opening" wait={200}>
          {TITLE}
        </Title>
      </EntranceScope>,
    );

    expect(titleOpening(text())).toMatchObject({
      animationDelay: 200,
      animationFillMode: 'backwards',
    });
  });

  // Reanimated is given the movement once React has drawn the title: drawn once, iOS would show it at
  // its place for an image, then behind its line. A second drawing in the same turn carries the first
  // place of the movement, and iOS shows the two as one.
  test('its first image is already the first of its movement', async () => {
    const phases: string[] = [];
    await render(
      <Profiler id="title" onRender={(_, phase) => phases.push(phase)}>
        {RISING.opening}
      </Profiler>,
    );

    expect(phases).toEqual(['mount', 'nested-update']);
    expect(StyleSheet.flatten(aroundTitle(text()).at(-1)!.props.style)).toHaveProperty(
      'overflow',
      'hidden',
    );
  });

  test('without what makes it rise, it is a text and nothing more', async () => {
    const still = [
      <Title key="none" size="heading">
        {TITLE}
      </Title>,
      <Title key="part" size="heading" rises="part">
        {TITLE}
      </Title>,
      <Title key="opening" size="heading" rises="opening">
        {TITLE}
      </Title>,
      <EntranceScope key="read" plays={false}>
        <Title size="heading" rises="opening">
          {TITLE}
        </Title>
      </EntranceScope>,
    ];
    for (const title of still) {
      await render(<View testID="around">{title}</View>);

      expect(screen.getByTestId('around').children).toEqual([text()]);
      await screen.unmount();
    }
  });

  test('With reduced motion it is there, and the end of the setting plays nothing', async () => {
    for (const title of rising) {
      await render(title);
      await reduceMotion(true);
      expect(aroundTitle(text())).toEqual([]);

      await reduceMotion(false);
      expect(titleOpening(text())).toBeNull();
      expect(titleBelow(text()) ?? 0).toBe(0);
      await screen.unmount();
    }
  });
});
