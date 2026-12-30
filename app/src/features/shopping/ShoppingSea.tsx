import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import { Layer } from '@/features/today/scene/Layer';
import { lookAt, ON_WATER, starsAt, sunAt } from '@/features/today/scene/moments';
import { useSceneNow } from '@/features/today/scene/SceneClock';
import { UNDER } from '@/features/today/scene/sceneSizes';
import { Sky } from '@/features/today/scene/Sky';
import { useSceneCovered } from '@/features/today/scene/useSceneScroll';
import { DECORATION } from '@/ui/art/decoration';
import { INK_LINE, InkLine } from '@/ui/art/InkLine';
import { Mascot } from '@/ui/art/Mascot';
import { useAmbient } from '@/ui/art/useAmbient';
import { Wave, WAVE, waveUnit } from '@/ui/art/Wave';
import { Fold } from '@/ui/motion/Fold';
import { RollingNumber } from '@/ui/motion/RollingNumber';
import { Turned } from '@/ui/motion/Turned';
import { useTold } from '@/ui/motion/useTold';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title, useTitleStyle } from '@/ui/Title';

import { SeaBar, type SeaMenu } from './SeaBar';
import { BEHIND } from './seaSizes';
import type { SeaText } from './seaText';
import { listTexts } from './texts';
import type { Sea } from './useSea';

/** From the mascot to the edge of the screen. */
const MASCOT_RIGHT = 22;

type Props = {
  sea: Sea;
  /** What it says; undefined until the list is read: the room of a title is kept, and nothing is said. */
  text: SeaText | undefined;
  menu: SeaMenu;
};

/**
 * The top of the shopping list (bare-screens design D2): a sea under the sky of the hour, that of
 * Aujourd'hui, which rises as things are taken until the mascot comes out of it. In the flow of the page,
 * over its margins and under the bar. The near water never goes lower than the edge of its text, which gives
 * it its height: what is written is on it at every level and text size. It only ever moves by `transform`.
 */
export function ShoppingSea({ sea, text, menu }: Props) {
  const { scheme, spacing } = useTheme();
  const window = useWindowDimensions();
  const now = useSceneNow();
  const covered = useSceneCovered(sea.scroll);
  // One answer for the whole scene.
  const { moves } = useAmbient({ covered });
  const look = lookAt(now, scheme);
  const { sizes, level, out, scroll } = sea;
  const { rise, air, crest, unit } = sizes;
  /** Only a list that holds something may be all taken: an empty one, or one never received, has no mascot. */
  const holds = text?.kind === 'left' || text?.kind === 'taken';
  /** Something of it is out of the water: emptied, the list keeps it until it is under again. */
  const seen = useTold(
    useDerivedValue(() => out.get() > 0),
    false,
  );
  /** Of the near wave, which grows with a wide window. */
  const swell = waveUnit(window);
  const [near, behind] = [useRisen(level, rise), useRisen(level, rise)];

  return (
    <>
      <SeaBar ground={look.ground} written={look.written} onWater={covered} {...menu} />
      {/* What a pull uncovers. */}
      <View
        {...DECORATION}
        testID="sea-pull"
        style={[
          styles.above,
          { top: -window.height, height: window.height, backgroundColor: look.sky.top },
        ]}
      />
      <View
        testID="shopping-sea"
        // Behind the near sea, which is not quite opaque.
        style={[styles.scene, { marginHorizontal: -spacing.lg, backgroundColor: look.sea.near }]}
      >
        <View
          {...DECORATION}
          testID="sea-sky"
          style={{ height: air, backgroundColor: look.sky.horizon }}
        >
          <Sky
            look={look}
            sun={sunAt(now)}
            stars={starsAt(now)}
            unit={unit}
            horizon={BEHIND}
            depth={scroll.depth}
            moves={moves}
          />
          <Animated.View
            testID="sea-behind"
            // As deep under the near line as it rises: no sky is ever seen through the near water.
            style={[
              styles.wave,
              { height: BEHIND + WAVE.line + UNDER + rise, bottom: -UNDER - rise },
              behind,
            ]}
          >
            <Layer
              of="middle"
              depth={scroll.depth}
              testID="sea-behind-layer"
              style={StyleSheet.absoluteFill}
            >
              <Wave sea="middle" look={look} moves={moves} />
            </Layer>
          </Animated.View>
          {holds || seen ? (
            <SeaMascot
              out={out}
              crest={crest}
              air={air}
              height={sizes.mascot}
              ground={look.ground}
              moves={moves && seen}
            />
          ) : null}
        </View>
        <View
          testID="sea-water"
          onLayout={scroll.onWaterLayout}
          style={{
            // Under the lines of the swell.
            paddingTop: (WAVE.foot - WAVE.line) * swell,
            paddingHorizontal: spacing.lg,
            paddingBottom: (window.width * INK_LINE.height) / INK_LINE.width,
          }}
        >
          <Animated.View
            {...DECORATION}
            testID="sea-near"
            // Down to the end of the scene once it has risen.
            style={[styles.wave, { top: -WAVE.line * swell, bottom: -rise }, near]}
          >
            <Wave sea="near" look={look} moves={moves} />
          </Animated.View>
          <Said text={text} />
          <InkLine />
        </View>
      </View>
    </>
  );
}

/** One of the two seas, at the level of the list. One each: their view is their own. */
function useRisen(level: Sea['level'], rise: number) {
  return useAnimatedStyle(() => ({ transform: [{ translateY: -rise * level.get() }] }));
}

type MascotProps = Pick<Sea, 'out'> & {
  crest: number;
  air: number;
  height: number;
  ground: 'light' | 'dark';
  /** While something of it is out. */
  moves: boolean;
};

/**
 * Behind the near sea. Under the water it is below the frame that cuts it, so that nothing of it is seen
 * through; out of it, that frame ends lower than its tail.
 */
function SeaMascot({ out, crest, air, height, ground, moves }: MascotProps) {
  const coming = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - out.get()) * (air - crest) }],
  }));
  return (
    <View testID="sea-mascot-frame" style={styles.frame}>
      <Animated.View testID="sea-mascot" style={[styles.mascot, { top: crest }, coming]}>
        <Mascot pose="awake" height={height} ground={ground} moves={moves} />
      </Animated.View>
    </View>
  );
}

/** How many are left, or that none is, and for how many recipes. */
function Said({ text }: { text: SeaText | undefined }) {
  const { spacing } = useTheme();
  const size = useAccessibilityTextSize() ? 'subheading' : 'heading';
  const title = useTitleStyle(size);
  const detail = text?.detail ?? null;
  return (
    <>
      <Turned face={text?.kind ?? 'reading'}>
        {text === undefined ? (
          <View {...DECORATION} testID="sea-waiting" style={styles.waiting}>
            <Title size={size}>{listTexts.allTaken}</Title>
          </View>
        ) : text.left === null ? (
          <Title size={size} accessibilityRole="header" style={styles.written}>
            {text.title}
          </Title>
        ) : (
          <RollingNumber
            value={text.left}
            after={` ${text.title}`}
            weight="bold"
            accessibilityRole="header"
            // No accented capital in it: it needs no room above its line, which would cut its digits.
            style={[title, styles.number]}
          />
        )}
      </Turned>
      {/* Anew once the list is read: what it says then is simply there. */}
      <Fold
        key={text === undefined ? 'reading' : 'read'}
        testID="sea-detail"
        open={detail !== null}
        style={{ paddingTop: spacing.xxs }}
      >
        <ThemedText size="callout" style={styles.written}>
          {detail}
        </ThemedText>
      </Fold>
    </>
  );
}

const styles = StyleSheet.create({
  above: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  scene: {
    overflow: 'hidden',
  },
  wave: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  frame: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  mascot: {
    position: 'absolute',
    right: MASCOT_RIGHT,
  },
  written: {
    color: ON_WATER,
  },
  number: {
    color: ON_WATER,
    marginTop: 0,
    paddingTop: 0,
  },
  waiting: {
    opacity: 0,
  },
});
