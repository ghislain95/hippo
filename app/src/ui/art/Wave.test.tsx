// The sea of Aujourd'hui (today-scene design D2, D3), on the real engine of Reanimated and on a real
// route. jest plays no CSS animation: what is checked is the movement the engine is given.
import { AccessibilityInfo, AppState, Dimensions, StyleSheet, View } from 'react-native';
import * as ReactNative from 'react-native';

import { lookOf, WATER, type Moment } from '@/features/today/scene/moments';
import { givenAnimation } from '@/testing/motion';
import tokens from '@/ui/theme/tokens.json';

import manifest from '../../../art/manifest.json';

import { Mascot } from './Mascot';
import { useAmbient } from './useAmbient';
import { Wave, WAVE, type Sea } from './Wave';

// After what is above, which has the real engine by then: this library puts the mock back for what
// is loaded after it.
import { Stack } from 'expo-router';
import { act, renderRouter, screen } from 'expo-router/testing-library';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const seas = ['far', 'middle', 'near'] as const;
const [INK, IVORY] = [tokens.colors.light.text, tokens.colors.dark.text];
const window = Dimensions.get('window');

/** The three waves and the mascot, moved by one answer of `useAmbient`, or told to move or not. */
function Scene({ moment, moves }: { moment: Moment; moves?: boolean }) {
  const ambient = useAmbient();
  return (
    <>
      {seas.map((sea) => (
        <View key={sea}>
          <Wave sea={sea} look={lookOf(moment, 'light')} moves={moves ?? ambient.moves} />
        </View>
      ))}
      <Mascot pose="awake" height={268} />
    </>
  );
}

async function show({ width = 393, ...props }: { width?: number; moment?: Moment } = {}) {
  await act(async () => Dimensions.set({ window: { ...window, width } }));
  await renderRouter({
    _layout: () => <Stack />,
    index: () => <Scene moment="morning" {...props} />,
  });
  await act(async () => jest.advanceTimersByTime(0));
}

const drift = (sea: Sea) => givenAnimation(screen.getByTestId(`wave-${sea}-drift`, hidden))!;
const styleOf = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style);
/** Where a wave is `ms` after its movement was given, in points from its frame. */
function placeAt(sea: Sea, ms: number): number {
  const given = drift(sea);
  const { from, to } = given.animationName as Record<
    'from' | 'to',
    { transform: { translateX: number }[] }
  >;
  const [start, end] = [from, to].map(({ transform }) => transform[0]!.translateX);
  const periods = (ms - Number(given.animationDelay)) / Number(given.animationDuration);
  const part = periods - Math.floor(periods);
  return start! + (end! - start!) * (given.animationDirection === 'reverse' ? 1 - part : part);
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.replaceProperty(AppState, 'currentState', 'active');
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('light');
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('The scene moves only while it is seen', () => {
  test('The waves drift', async () => {
    await show();

    for (const sea of seas) {
      expect(drift(sea)).toMatchObject({
        animationPlayState: 'running',
        animationTimingFunction: 'linear',
        animationIterationCount: 'infinite',
      });
      // Slowly, by one period, which brings the same drawing back.
      const travelled = Math.abs(placeAt(sea, 1_000) - placeAt(sea, 0)) % WAVE.period;
      expect(Math.min(travelled, WAVE.period - travelled)).toBeGreaterThan(5);
      expect(Math.min(travelled, WAVE.period - travelled)).toBeLessThan(15);
    }
    expect(seas.map((sea) => drift(sea).animationDuration)).toEqual([19_000, 27_000, 23_000]);
  });

  test('The waves are still with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await show();

    expect(seas.map((sea) => drift(sea).animationPlayState)).toEqual(Array(3).fill('paused'));
    expect(givenAnimation(screen.getByTestId('mascot-body', hidden))).toBeNull();
    // Still, they do not swell together: each stopped at its own place.
    const crests = seas.map((sea) => placeAt(sea, 0));
    for (const [one, other] of [
      [crests[0], crests[1]],
      [crests[1], crests[2]],
      [crests[0], crests[2]],
    ] as const) {
      const apart = Math.abs(one! - other!);
      expect(Math.min(apart, WAVE.period - apart)).toBeGreaterThan(WAVE.period / 6);
    }
  });

  test('a wave that rests is only paused: it stops where it is, and goes on from there', async () => {
    await show();
    const moving = seas.map(drift);

    await act(async () => {
      jest.replaceProperty(AppState, 'currentState', 'background');
      jest
        .mocked(AppState.addEventListener)
        .mock.calls.forEach(([type, listener]) => type === 'change' && listener('background'));
    });

    // Anything else that changed would start the movement again from its first place.
    expect(seas.map(drift)).toEqual(
      moving.map((given) => ({ ...given, animationPlayState: 'paused' })),
    );
  });
});

describe('a wave', () => {
  test.each([375, 440, 466, 669])(
    'covers a window of %d points, all along its drift',
    async (width) => {
      await show({ width });
      const drawn = manifest.images['art/wave-water.png'];
      expect(drawn.width / drawn.height).toBeCloseTo(WAVE.width / WAVE.height);

      for (const sea of seas) {
        const frame = styleOf(`wave-${sea}-drift`);
        expect(Number(frame.width) / Number(frame.height)).toBeCloseTo(WAVE.width / WAVE.height);
        for (let ms = 0; ms < 30_000; ms += 500) {
          const left = placeAt(sea, ms);
          expect(left).toBeLessThanOrEqual(0);
          // A thousandth of a point: what the sums round.
          expect(left + Number(frame.width)).toBeGreaterThanOrEqual(width - 0.001);
        }
        // Cut at the edges of its frame, and as deep as it: water goes on under the drawing.
        expect(styleOf(`wave-${sea}`)).toMatchObject({ top: 0, bottom: 0, overflow: 'hidden' });
        expect(styleOf(`wave-${sea}-depth`)).toMatchObject({ top: frame.height, bottom: 0 });
      }
    },
  );

  test('has the colour of its place in the sea, at each hour', async () => {
    for (const [moment, edge, strength] of [
      ['morning', INK, 1],
      ['night', IVORY, 0.55],
    ] as const) {
      await show({ moment });
      for (const sea of seas) {
        const water = lookOf(moment, 'light').sea[sea];
        // The mascot shows a little through the near one, and that one only.
        const opacity = sea === 'near' ? WATER : 1;
        expect(styleOf(`wave-${sea}-water`)).toMatchObject({ tintColor: water, opacity });
        expect(styleOf(`wave-${sea}-depth`)).toMatchObject({ backgroundColor: water, opacity });
        expect(styleOf(`wave-${sea}-lines`)).toMatchObject({ tintColor: IVORY });
        // Its edge is in what is written on the sky: ink would melt into the night.
        expect(styleOf(`wave-${sea}-edge`)).toMatchObject({ tintColor: edge, opacity: strength });
      }
      await screen.unmount();
    }
  });

  test('is hidden from VoiceOver and takes no touch', async () => {
    await show();

    expect(screen.queryByTestId('wave-near')).toBeNull();
    expect(screen.getByTestId('wave-near', hidden)).toHaveProp('pointerEvents', 'none');
  });
});
