import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { lookOf } from '@/features/today/scene/moments';
import { SEAS, UNDER } from '@/features/today/scene/sceneSizes';
import { Stars } from '@/features/today/scene/Stars';
import { Wave, WAVE, waveUnit } from '@/ui/art/Wave';
import { DECORATION } from '@/ui/art/decoration';
import { useAmbient } from '@/ui/art/useAmbient';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { entranceOf } from '@/ui/motion/movements';
import { Slide } from '@/ui/motion/Slide';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { EndTexts, type EndProps } from './EndTexts';
import { NightMascot } from './NightMascot';
import { NightMoon } from './NightMoon';
import { nightSizes, STARS } from './nightSizes';
import { useCelebration } from './useCelebration';
import { RISES_MS, type Nightfall } from './useNightfall';

/** After the night starts to rise, when its texts start to enter (ms): its edge has just passed them. */
const TEXTS_MS = 160;

type Props = EndProps & {
  nightfall: Nightfall;
  /** It moves neither up nor down (`useNightfall`). */
  still: boolean;
  /** Something hides it whole: it rests. */
  covered: boolean;
  /** What covers the top of the scroll view: the night goes under it. */
  headerHeight: number;
  /** What is written over its sky, from the top of the screen down. */
  top: number;
  /** What it leaves empty at the bottom of the screen: the room of the buttons of a card. */
  room: number;
  /** Told at each layout: a night taller than the window scrolls. */
  onHeight: (height: number) => void;
};

/**
 * The last page of the review (living-review design D7, D8): the sea at night, that rises over the whole
 * screen from under its edge, with what is left written on the water. The first child of what scrolls:
 * the lines at the top of the page and the cards are over it. It takes no touch while it moves: its
 * button passes where « Bien rangé » was, and a finger that goes on pressing must not complete the
 * review.
 */
export function Night({
  nightfall,
  still,
  covered,
  headerHeight,
  top,
  room,
  onHeight,
  ending,
  onEnding,
  ...texts
}: Props) {
  const { spacing, scheme } = useTheme();
  const window = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const { up, there, falls, reached } = nightfall;
  const { moves } = useAmbient({ covered: !up || covered });
  const celebrates = useCelebration({ reached, up, ending, onEnding });
  // Decided once, as an `Entrance`'s.
  const [fades] = useState(() =>
    reducedMotion && reached ? entranceOf('content', 0, true) : null,
  );
  const look = lookOf('night', scheme);
  const swell = waveUnit(window);
  const sizes = nightSizes(window);
  return (
    <Slide
      testID="review-night"
      down={up ? 0 : window.height}
      pace={up ? 'tide' : 'sheet'}
      pointerEvents={there ? 'auto' : 'none'}
      // On its way down, the card that came back is the one read.
      accessibilityElementsHidden={falls}
      onLayout={({ nativeEvent }) => onHeight(nativeEvent.layout.height)}
      style={[
        styles.night,
        // Behind the front sea, which is not quite opaque: the tail of the mascot shows through it.
        { top: -headerHeight, minHeight: window.height, backgroundColor: look.sea.near },
        fades,
      ]}
    >
      {/* What a pull uncovers, past both ends: only once it is there, or it would cover the page. */}
      {there ? (
        <>
          <View
            {...DECORATION}
            testID="night-above"
            style={[
              styles.beyond,
              { bottom: '100%', height: window.height, backgroundColor: look.sky.top },
            ]}
          />
          <View
            {...DECORATION}
            testID="night-below"
            style={[
              styles.beyond,
              { top: '100%', height: window.height, backgroundColor: look.sea.near },
            ]}
          />
        </>
      ) : null}
      <View
        testID="night-sky"
        style={[styles.half, { paddingTop: top, backgroundColor: look.sky.top }]}
      >
        {/* All that is silent; the name of the moon, beside it, is read. */}
        <View {...DECORATION} testID="night-drawing" style={StyleSheet.absoluteFill}>
          <View
            style={[
              styles.beyond,
              {
                top,
                bottom: SEAS.far - UNDER,
                backgroundImage: `linear-gradient(to bottom, ${look.sky.top}, ${look.sky.horizon})`,
              },
            ]}
          />
          <View style={[styles.beyond, { top, bottom: SEAS.far }]}>
            <Stars places={STARS} moves={moves} />
          </View>
          {(['far', 'middle'] as const).map((sea) => (
            <View
              key={sea}
              style={[styles.beyond, { bottom: -UNDER, height: SEAS[sea] + WAVE.line + UNDER }]}
            >
              <Wave sea={sea} look={look} moves={moves} />
            </View>
          ))}
          <NightMascot sizes={sizes} fallsAsleep={celebrates && !still} moves={moves} />
        </View>
        {/* The room of the mascot over the water: what the window has left is over it. */}
        <View style={{ height: sizes.awake - sizes.under }} />
        <NightMoon look={look} top={top} bottom={SEAS.far + WAVE.line * swell} />
      </View>
      <View
        testID="night-water"
        style={[
          styles.half,
          {
            // Under the lines of the swell.
            paddingTop: (WAVE.foot - WAVE.line) * swell + spacing.sm,
            paddingHorizontal: spacing.xxl,
            paddingBottom: room,
          },
        ]}
      >
        <View style={[styles.beyond, { top: -WAVE.line * swell, bottom: 0 }]}>
          <Wave sea="near" look={look} moves={moves} />
        </View>
        <EntranceScope plays={celebrates} wait={still ? 0 : RISES_MS + TEXTS_MS}>
          <EndTexts {...texts} takesFocus={reached} onWater />
        </EntranceScope>
      </View>
    </Slide>
  );
}

const styles = StyleSheet.create({
  night: {
    left: 0,
    position: 'absolute',
    right: 0,
  },
  // What the window has left is shared by the two: over the mascot, and over the texts.
  half: {
    flexGrow: 1,
    justifyContent: 'flex-end',
  },
  beyond: {
    left: 0,
    position: 'absolute',
    right: 0,
  },
});
