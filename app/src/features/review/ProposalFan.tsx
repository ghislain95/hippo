import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { CoverPicture } from '@/features/covers/CoverImage';
import { coverOf } from '@/features/covers/coverOf';
import type { LibraryEntry } from '@/features/offline/queries';
import { DECORATION } from '@/ui/art/decoration';
import { timingOf } from '@/ui/motion/movements';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { COVER, FAN_HEIGHT, fanPlace, type FanPlace } from './fan';

type Props = {
  /** The latest first. */
  entries: readonly LibraryEntry[];
  /** Its card is the one in front: behind, they are still in a pile. */
  opens: boolean;
};

/**
 * The covers of the items a proposal is about, in a fan (news-screens design D5): it opens once, from a
 * pile, as its card comes in front. A decoration: the titles are written under it.
 */
export function ProposalFan({ entries, opens }: Props) {
  const reducedMotion = useReducedMotion();
  const open = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => {
    if (reducedMotion) {
      open.set(1);
    } else if (opens) {
      open.set(withTiming(1, timingOf('fan')));
    }
  }, [open, opens, reducedMotion]);
  return (
    <View {...DECORATION} testID="proposal-fan" style={styles.fan}>
      {entries
        .map((entry, index) => (
          <FanCover
            key={entry.summary.id}
            entry={entry}
            place={fanPlace(index, entries.length)}
            open={open}
          />
        ))
        // Drawn last, the latest is over the others.
        .reverse()}
    </View>
  );
}

type CoverProps = { entry: LibraryEntry; place: FanPlace; open: SharedValue<number> };

function FanCover({ entry: { summary, category }, place, open }: CoverProps) {
  const theme = useTheme();
  const placed = useAnimatedStyle(() => {
    const part = open.get();
    return {
      transform: [
        { translateX: place.x * part },
        { translateY: place.y * part },
        { rotate: `${(place.turn * part).toFixed(2)}deg` },
      ],
    };
  });
  return (
    <Animated.View
      testID="fan-cover"
      style={[
        styles.cover,
        { borderRadius: theme.radius.tile, borderColor: theme.colors.surface },
        placed,
      ]}
    >
      <CoverPicture
        id={summary.id}
        cover={coverOf(summary)}
        kind={summary.kind}
        colour={category?.color}
        large={false}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fan: {
    height: FAN_HEIGHT,
    alignItems: 'center',
  },
  cover: {
    ...COVER,
    position: 'absolute',
    // Half of what the turned ones need above them.
    top: (FAN_HEIGHT - COVER.height) / 4,
    // What parts one from the one under it.
    borderWidth: 2,
    overflow: 'hidden',
  },
});
