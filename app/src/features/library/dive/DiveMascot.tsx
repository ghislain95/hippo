import { StyleSheet, View } from 'react-native';
import Animated, { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { Mascot } from '@/ui/art/Mascot';
import { mascotPoses } from '@/ui/art/mascotPoses';
import { useAmbient } from '@/ui/art/useAmbient';
import type { ScrollDistance } from '@/ui/motion/scroll';
import { useAlongLine } from '@/ui/motion/useAlongLine';
import { useTold } from '@/ui/motion/useTold';
import { useTurn } from '@/ui/motion/useTurn';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { MASCOT, type Places } from './places';

/** Whether the screen is at its bottom, where the mascot sleeps. */
type Arrived = Pick<SharedValue<boolean>, 'get'>;

const { box } = mascotPoses.diving;
const DIVING = { width: MASCOT, height: (MASCOT * box.height) / box.width };

type DivingProps = {
  places: Places;
  bar: number;
  distance: ScrollDistance;
  arrived: Arrived;
};

/**
 * The mascot that dives along the line (dive design D7), at one height of the screen, under the list:
 * it passes behind the cards. The scroll alone moves it. Not with reduced motion.
 */
export function DiveMascot(props: DivingProps) {
  return useReducedMotion() ? null : <Diving {...props} />;
}

function Diving({ places: { line, mascot }, bar, distance, arrived }: DivingProps) {
  const { along, turned, followed } = useAlongLine(distance, line, mascot);
  const there = useTurn(useDerivedValue(() => followed.get() && !arrived.get()));
  return (
    <Animated.View
      {...DECORATION}
      testID="dive-mascot"
      style={[
        styles.diving,
        { top: bar + mascot - DIVING.height / 2, left: -DIVING.width / 2 },
        along,
        there,
      ]}
    >
      <Animated.View testID="dive-mascot-turned" style={turned}>
        <Mascot pose="diving" height={DIVING.height} ground="dark" moves={false} />
      </Animated.View>
    </Animated.View>
  );
}

type SleeperProps = {
  /** How far under the top of the bottom its middle is: where the one that dives stops. */
  middle: number;
  height: number;
  arrived: Arrived;
};

/**
 * The mascot asleep where the line ends, larger than the one that dives, alone there. It takes the
 * place of the one that dives once the screen is there, and breathes for a minute at most: all that
 * moves by itself on this screen. With reduced motion it is there from the start, still.
 */
export function DiveSleeper({ middle, height, arrived }: SleeperProps) {
  const reducedMotion = useReducedMotion();
  const there = useTurn(arrived);
  const { moves } = useAmbient({ covered: !useTold(arrived, false) });
  const place = [styles.asleep, { top: middle - height / 2 }];
  const mascot = <Mascot pose="asleep" height={height} ground="dark" moves={moves} />;
  return reducedMotion ? (
    <View {...DECORATION} testID="dive-sleeper" style={place}>
      {mascot}
    </View>
  ) : (
    <Animated.View {...DECORATION} testID="dive-sleeper" style={[place, there]}>
      {mascot}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  diving: {
    position: 'absolute',
  },
  asleep: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
