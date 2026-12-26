import { useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useRef, useState, type Ref } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type ViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  useEditionOfDay,
  useFinishEdition,
  type ShownEdition,
} from '@/features/offline/useEditions';
import { DECORATION } from '@/ui/art/decoration';
import { Mascot } from '@/ui/art/Mascot';
import { useAmbient } from '@/ui/art/useAmbient';
import { EDITION_SEA, ON_WATER } from '@/ui/art/water';
import { Wave, WAVE, waveUnit } from '@/ui/art/Wave';
import { Button } from '@/ui/Button';
import { parisTime } from '@/ui/dates';
import type { ScrollDistance } from '@/ui/motion/scroll';
import { useCardDive, useCardPlace, useCardRise } from '@/ui/motion/useCardPlace';
import { useBottomInset } from '@/ui/tabBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { editionFinished } from './cardInFront';
import { CardTitle } from './CardTitle';
import { waysFrom, type OnStep } from './StoryPlace';
import { editionTexts, morningTexts } from './texts';

/** How far the waves behind are over the nearest one, in points, at the size of their drawing. */
const BEHIND = { far: 40, middle: 20 };
/** The mascot, in points: what is out of the water at most, its tail behind the wave, and its room. */
const MASCOT = { over: 180, tail: 56, room: 16 };

type Props = {
  shown: ShownEdition;
  /** How many events come before it: VoiceOver goes back to the last one from its title. */
  count: number;
  /** Where the cards are (`useFollowedCards`): this one is after the events. */
  place: ScrollDistance;
  /** It is the one in front: it moves by itself only then. */
  inFront: boolean;
  onStep: OnStep;
  title: Ref<ViewInstance> | undefined;
};

/**
 * The last card of an edition (RG-122, RG-123, news-cards design D8): its end, in the words of its list,
 * and what closes the screen. « J'ai terminé », of the edition Aujourd'hui shows while it is to read,
 * makes it read as at the end of the list; reaching this card reads nothing.
 *
 * A sea that rises with it from the lower third of the card to the upper one, in one block with what is
 * written on it: ivory is never over the surface of the card (D13). The mascot reads behind the nearest
 * wave, and sleeps once the edition is read. None at the accessibility text sizes, where the sea is higher.
 */
export function EndCard({ shown: { edition, read }, count, place, inFront, onStep, title }: Props) {
  const { scheme, spacing } = useTheme();
  const inset = useBottomInset();
  const large = useAccessibilityTextSize();
  const window = useWindowDimensions();
  const { moves } = useAmbient({ covered: !inFront });
  const unit = waveUnit(window);
  const tall = window.height - useHeaderHeight();
  /** Between the top of the card and its water. */
  const air = large ? BEHIND.far * unit + WAVE.line * unit : tall / 3;
  const away = useCardPlace(place, count);
  const rise = useCardRise(away, (2 * tall) / 3 - air);
  const today = parisTime(useNow()).date;
  const ofDay = useEditionOfDay(today).value?.edition ?? null;
  const finishEdition = useFinishEdition();
  const router = useRouter();
  const texts = edition.date === today ? morningTexts.today : morningTexts.yesterday;

  // A second touch may come before the screen has gone: it would close the one under it too.
  const closed = useRef(false);
  const close = () => {
    if (!closed.current) {
      closed.current = true;
      router.back();
    }
  };
  const [finished, setFinished] = useState(false);
  const finish = () => {
    setFinished(true);
    // Not kept (storage full), it is still to read: the list says so.
    finishEdition(edition.date).catch(() => undefined);
    editionFinished(edition.made_at);
    close();
  };
  const sea = EDITION_SEA[scheme];
  const waves = { look: sea, moves };
  return (
    <Animated.View testID="end-rise" style={[styles.page, rise]}>
      <ScrollView
        testID="end-card"
        scrollsToTop={false}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={styles.content}
      >
        {(['far', 'middle'] as const).map((one) => (
          <View key={one} style={[styles.sea, { top: air - (BEHIND[one] + WAVE.line) * unit }]}>
            <Wave sea={one} testID={`end-card-${one}`} {...waves} />
          </View>
        ))}
        {large ? null : (
          <EndMascot
            pose={read || finished ? 'asleep' : 'reading'}
            air={air}
            away={away}
            moves={moves}
          />
        )}
        <View style={[styles.sea, { top: air - WAVE.line * unit }]}>
          <Wave sea="near" testID="end-card-near" {...waves} />
        </View>
        {/* What a pull uncovers. */}
        <View
          {...DECORATION}
          testID="end-card-depth"
          style={[styles.depth, { height: window.height, backgroundColor: sea.sea.near }]}
        />
        <View
          testID="end-card-words"
          style={[
            styles.words,
            {
              gap: spacing.sm,
              padding: spacing.lg,
              // Under the lines of the nearest wave.
              paddingTop: air + (WAVE.foot - WAVE.line) * unit + spacing.sm,
              paddingBottom: spacing.lg + inset,
            },
          ]}
        >
          <CardTitle
            ref={title}
            text={texts.end}
            size={large ? 'subheading' : 'heading'}
            style={styles.written}
            actions={waysFrom(count, count, onStep)}
          />
          {texts.next === null ? null : (
            <ThemedText size="callout" style={styles.written}>
              {texts.next}
            </ThemedText>
          )}
          {!read && ofDay?.edition.date === edition.date ? (
            <Button label={editionTexts.done} onPress={finish} ground="dark" />
          ) : (
            <Button label={editionTexts.backToList} onPress={close} ground="dark" />
          )}
        </View>
      </ScrollView>
    </Animated.View>
  );
}

type EndMascotProps = {
  pose: 'reading' | 'asleep';
  /** Between the top of the card and the water. */
  air: number;
  away: ScrollDistance;
  moves: boolean;
};

/** Behind the nearest wave, cut under it: it is out of the water on the card in front alone. */
function EndMascot({ pose, air, away, moves }: EndMascotProps) {
  const height = Math.min(MASCOT.over, air - MASCOT.room) + MASCOT.tail;
  return (
    <View {...DECORATION} style={[styles.over, { height: air + MASCOT.tail }]}>
      <Animated.View testID="card-mascot" style={useCardDive(away, height)}>
        <Mascot pose={pose} height={height} moves={moves} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
  },
  depth: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: '100%',
  },
  over: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    left: 0,
    overflow: 'hidden',
    position: 'absolute',
    right: 0,
    top: 0,
  },
  page: {
    flex: 1,
  },
  sea: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  words: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  written: {
    color: ON_WATER,
    textAlign: 'center',
  },
});
