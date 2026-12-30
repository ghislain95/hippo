import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useIsShown } from '@/features/classification/useCloseSheet';
import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { useOpenReview } from '@/features/review/opening/openingSea';
import { DECORATION } from '@/ui/art/decoration';
import { Bubbles } from '@/ui/art/Bubbles';
import { INK_LINE, InkLine } from '@/ui/art/InkLine';
import { Mascot } from '@/ui/art/Mascot';
import { mascotPoses } from '@/ui/art/mascotPoses';
import { useAmbient } from '@/ui/art/useAmbient';
import { Wave, WAVE, waveUnit } from '@/ui/art/Wave';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';

import { Bottle } from './Bottle';
import { BottlePress } from './BottlePress';
import { Layer } from './Layer';
import { Glitter } from './Glitter';
import { lookAt, momentAt, ON_WATER, poses, starsAt, sunAt } from './moments';
import { SceneBar } from './SceneBar';
import { useSceneNow } from './SceneClock';
import { ScenePress } from './ScenePress';
import { LEAST_AIR, sceneSizes, SEAS, TAIL, UNDER } from './sceneSizes';
import { UNKNOWN_TEXT, type SceneText } from './sceneText';
import { Shade } from './Shade';
import { Sky } from './Sky';
import { useSceneMascot } from './useSceneMascot';
import { useSceneCovered, type SceneScroll } from './useSceneScroll';

/** From the mascot to the edge of the screen: asleep, it is wider. */
const MASCOT_RIGHT = { asleep: 14, awake: 22, reading: 22, diving: 22 };

/** The most a title to resume takes at the standard text sizes. */
const TITLE_LINES = 4;

type Props = {
  /** « Jeudi 3 décembre ». */
  date: string;
  /**
   * The one thing to do; null without any: the date is the title. Undefined while the copy has not
   * answered: the scene keeps the room of a sentence, so that the likely case moves nothing.
   */
  text: SceneText | null | undefined;
  scroll: SceneScroll;
  /** The bottle of a Sunday (RG-167): whether its card is unfolded, and what a touch does; null without. */
  bottle: { open: boolean; onPress: () => void } | null;
};

/**
 * The top of Aujourd'hui (today-scene design D4): the sea under the sky of the hour, with the mascot,
 * and what there is to do, on the water. In the flow of the page, over the margins of `Screen` and
 * under the bar; only the air has a height of its own, the water is as tall as its text. What is behind
 * the front wave follows the scroll (design D3), and the scene cuts what goes past its end.
 */
export function TodayScene({ date, text, scroll, bottle }: Props) {
  const { scheme, spacing } = useTheme();
  const window = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const now = useSceneNow();
  const covered = useSceneCovered(scroll);
  // One answer for the whole scene.
  const { moves } = useAmbient({ covered });
  const { depth } = scroll;
  const look = lookAt(now, scheme);
  const sun = sunAt(now);
  const pose = poses[momentAt(now)];
  const { air, mascot, unit, underDate } = sceneSizes(window, large, pose);

  /** Of the front wave, which grows with a wide window. */
  const swell = waveUnit(window);

  const { box } = mascotPoses[pose];
  const width = (box.width / box.height) * mascot;
  /** The middle of the mascot, from the right: all that goes with it takes its place from there. */
  const across = MASCOT_RIGHT[pose] + width / 2;
  const right = across - width / 2;
  const dateRight = underDate ? spacing.lg : right + width + spacing.sm;
  const above = mascot - TAIL;
  const { dive, answering, seen, onPress } = useSceneMascot(scroll, above);

  /** A finger is on the bottle: it gives way, drawn as it is under its place. */
  const [held, setHeld] = useState(false);

  const router = useRouter();
  const isShown = useIsShown();
  const openReview = useOpenReview();
  // Here, and not where it is pressed: a sync may take the button away while the sea rises.
  const open = (opens: Href) => {
    if (opens !== '/review') {
      router.navigate(opens);
      return;
    }
    openReview(look, (abandon) => {
      if (isShown()) {
        router.navigate(opens);
      } else {
        abandon();
      }
    });
  };

  return (
    <>
      <SceneBar ground={look.ground} written={look.written} onWater={covered} />
      {/* What a pull uncovers. */}
      <View
        {...DECORATION}
        testID="scene-pull"
        style={[
          styles.above,
          { top: -window.height, height: window.height, backgroundColor: look.sky.top },
        ]}
      />
      <View
        testID="today-scene"
        style={[
          styles.scene,
          {
            marginTop: -spacing.lg,
            marginHorizontal: -spacing.lg,
            // Behind the front sea, which is not quite opaque.
            backgroundColor: look.sea.near,
          },
        ]}
      >
        {/* From its bottom: the drawing is drawn first, the date over it, and laid out above it. */}
        <View
          testID="scene-sky"
          style={[styles.sky, { minHeight: air, backgroundColor: look.sky.top }]}
        >
          <View
            {...DECORATION}
            testID="scene-drawing"
            // Its horizon goes on behind the far sea, which goes down.
            style={[styles.drawing, { minHeight: LEAST_AIR, backgroundColor: look.sky.horizon }]}
          >
            <Sky
              look={look}
              sun={sun}
              stars={starsAt(now)}
              unit={unit}
              horizon={SEAS.far * unit}
              depth={depth}
              moves={moves}
            />
            {(['far', 'middle'] as const).map((sea) => (
              <Layer
                key={sea}
                of={sea}
                depth={depth}
                testID={`scene-${sea}`}
                style={[styles.sea, { height: SEAS[sea] * unit + WAVE.line + UNDER }]}
              >
                <Wave sea={sea} look={look} moves={moves} />
              </Layer>
            ))}
            <Glitter
              sun={sun}
              colour={look.sun}
              unit={unit}
              horizon={SEAS.far * unit}
              depth={depth}
              moves={moves}
            />
            {bottle === null ? null : (
              <Bottle unit={unit} ground={look.ground} depth={depth} moves={moves} held={held} />
            )}
            <Animated.View testID="scene-mascot" style={[styles.mascot, { right }, dive]}>
              <Animated.View testID="scene-answer" style={answering}>
                <Mascot pose={pose} height={mascot} ground={look.ground} moves={moves} />
              </Animated.View>
            </Animated.View>
          </View>
          {text === null ? null : (
            <ThemedText
              testID="scene-date"
              size="callout"
              weight="semibold"
              style={{
                color: look.written,
                paddingLeft: spacing.lg,
                paddingRight: dateRight,
                paddingBottom: spacing.sm,
              }}
            >
              {date}
            </ThemedText>
          )}
        </View>
        <View
          testID="scene-water"
          onLayout={scroll.onWaterLayout}
          style={{
            gap: spacing.xs,
            // Under the lines of the swell.
            paddingTop: (WAVE.foot - WAVE.line) * swell,
            paddingHorizontal: spacing.lg,
            paddingBottom: (window.width * INK_LINE.height) / INK_LINE.width,
          }}
        >
          <View testID="scene-front" style={[styles.front, { top: -WAVE.line * swell }]}>
            <Wave sea="near" look={look} moves={moves} />
          </View>
          <Shade sun={sun} moves={moves} />
          <Bubbles seen={seen} across={across} colour={ON_WATER} />
          <ScenePress across={across} width={width} height={above} onPress={onPress} />
          {/* Where it is seen, over what is said: VoiceOver reads the screen from its top. */}
          {bottle === null ? null : (
            <BottlePress
              unit={unit}
              open={bottle.open}
              colour={look.written}
              onPress={bottle.onPress}
              onHeld={setHeld}
            />
          )}
          {text === null ? (
            <Title
              size={large ? 'subheading' : 'heading'}
              accessibilityRole="header"
              style={styles.written}
            >
              {date}
            </Title>
          ) : text === undefined ? (
            <View
              {...DECORATION}
              testID="scene-waiting"
              style={[styles.waiting, { gap: spacing.xs }]}
            >
              <Said text={UNKNOWN_TEXT} large={large} onOpen={open} />
            </View>
          ) : (
            <Said text={text} large={large} onOpen={open} />
          )}
          <InkLine />
        </View>
      </View>
    </>
  );
}

/** What there is to do: the mascot says it, a button does it. */
function Said({
  text,
  large,
  onOpen,
}: {
  text: SceneText;
  large: boolean;
  onOpen: (opens: Href) => void;
}) {
  const { spacing } = useTheme();
  const { overline, sentence, holdsTitle, isPrivate, detail, action } = text;
  return (
    <>
      {overline === null ? null : (
        // For the eye: VoiceOver has the sentence, then the button, which says it.
        <ThemedText size="caption" weight="semibold" accessible={false} style={styles.written}>
          {overline}
        </ThemedText>
      )}
      <View style={[styles.sentence, { gap: spacing.sm }]}>
        <Title
          size={large ? 'subheading' : 'heading'}
          accessibilityRole="header"
          accessibilityLabel={sentence.replaceAll(NO_BREAK_SPACE, ' ')}
          numberOfLines={holdsTitle && !large ? TITLE_LINES : undefined}
          style={[styles.written, styles.words]}
        >
          {sentence}
        </Title>
        {isPrivate ? (
          // For the eye: the button says it.
          <View {...DECORATION} testID="scene-private">
            <Icon name="lock.fill" size="callout" tintColor={ON_WATER} />
          </View>
        ) : null}
      </View>
      {detail === null ? null : (
        <ThemedText size="callout" style={styles.written}>
          {detail}
        </ThemedText>
      )}
      <View style={styles.action}>
        <Button
          label={action.label}
          accessibilityLabel={action.accessibilityLabel}
          onPress={() => onOpen(action.opens)}
          ground="dark"
        />
      </View>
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
  sky: {
    flexDirection: 'column-reverse',
  },
  drawing: {
    flexGrow: 1,
  },
  sea: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -UNDER,
  },
  mascot: {
    position: 'absolute',
    bottom: -TAIL,
  },
  front: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  written: {
    color: ON_WATER,
  },
  waiting: {
    opacity: 0,
  },
  sentence: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  words: {
    flexShrink: 1,
  },
  action: {
    alignItems: 'flex-start',
  },
});
