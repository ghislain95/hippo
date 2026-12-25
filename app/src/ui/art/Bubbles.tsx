import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { bubbleAt, ringAt, type Burst, type Rise } from '@/ui/motion/useBurst';

import { DECORATION } from './decoration';

/** A ring before it opens, and how far under the edge of the water it does, in points. */
const RING = { size: 120, under: 14 };

/** How far under that edge the bubbles come out. */
const DEEP = 84;
/** By group, the place of each bubble around its middle, and its size, in points. */
const GROUPS = [
  [
    [-14, 6, 9],
    [2, -8, 5],
    [12, 10, 7],
  ],
  [
    [-10, -6, 6],
    [6, 4, 11],
    [18, -10, 4],
  ],
  [
    [-6, 12, 7],
    [8, -4, 5],
    [-18, -8, 4],
  ],
  [
    [0, 8, 10],
    [-12, -4, 5],
    [14, -12, 6],
  ],
] as const;

type Props = {
  /** What `useBurst` sets off. */
  seen: Burst;
  /** Where they are, from the right of the view they are in; its top is the edge of the water. */
  across: number;
  colour: string;
};

/**
 * Two rings that open on the water and bubbles that rise to it (living-today design D5): always there,
 * unseen until `useBurst` sets them off, so that neither a touch nor a scroll draws anything.
 */
export function Bubbles({ seen, across, colour }: Props) {
  return (
    <View {...DECORATION} testID="bubbles" style={[styles.middle, { right: across }]}>
      {[0, 1].map((rank) => (
        <Ring key={rank} rank={rank} ring={seen.ring} colour={colour} />
      ))}
      {seen.rises.map((rise, turn) =>
        GROUPS.map((_, group) => (
          <Group key={`${turn} ${group}`} group={group} rise={rise} colour={colour} />
        )),
      )}
    </View>
  );
}

type RingProps = Pick<Burst, 'ring'> & { rank: number; colour: string };

function Ring({ rank, ring, colour }: RingProps) {
  const opening = useAnimatedStyle(() => ringAt(rank, ring.get()));
  return (
    <Animated.View testID="bubbles-ring" style={[styles.ring, { borderColor: colour }, opening]} />
  );
}

type GroupProps = { group: number; rise: Rise; colour: string };

function Group({ group, rise: { progress, groups }, colour }: GroupProps) {
  const rising = useAnimatedStyle(() => bubbleAt(group, group < groups.get() ? progress.get() : 1));
  return (
    <Animated.View testID="bubbles-group" style={[styles.group, rising]}>
      {GROUPS[group]?.map(([left, top, size]) => (
        <View
          key={left}
          style={[
            styles.bubble,
            {
              left: left - size / 2,
              top: top - size / 2,
              width: size,
              height: size,
              borderRadius: size / 2,
              borderColor: colour,
            },
          ]}
        />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  middle: {
    position: 'absolute',
    top: 0,
    width: 0,
    height: 0,
  },
  ring: {
    position: 'absolute',
    left: -RING.size / 2,
    top: RING.under - RING.size / 2,
    width: RING.size,
    height: RING.size,
    borderRadius: RING.size / 2,
    borderWidth: 2,
  },
  group: {
    position: 'absolute',
    top: DEEP,
    width: 0,
    height: 0,
  },
  bubble: {
    position: 'absolute',
    borderWidth: 1.4,
  },
});
