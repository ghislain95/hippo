import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { Eyelid, Mascot } from '@/ui/art/Mascot';
import { mascotPoses } from '@/ui/art/mascotPoses';
import { SwimmingBody, swimmerOf } from '@/ui/art/SwimmingBody';
import { useAmbient } from '@/ui/art/useAmbient';
import { xAt } from '@/ui/motion/line';
import { timingOf } from '@/ui/motion/movements';
import type { ScrollDistance } from '@/ui/motion/scroll';
import { useAlongLine } from '@/ui/motion/useAlongLine';
import type { Crossed } from '@/ui/motion/useCrossed';
import { useSwim } from '@/ui/motion/useSwim';
import { useTold } from '@/ui/motion/useTold';
import { useTurn } from '@/ui/motion/useTurn';
import { useWake } from '@/ui/motion/useWake';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { Halo } from './Halo';
import { darknessAt, haloAt } from './light';
import { MASCOT, type Places } from './places';
import { WakeBubbles } from './WakeBubbles';

/** So small, it bends more than the large ones: its tail goes some 5 points each way. */
const swimmer = swimmerOf({ long: MASCOT, bend: 1.6 });
/** One stroke every so many points: four or five on the height of a screen. */
const BEAT = 180;

const { box, eye } = mascotPoses.diving;

type DivingProps = {
  places: Places;
  bar: number;
  distance: ScrollDistance;
  /** The screen is at its bottom, where the mascot sleeps. */
  arrived: Crossed;
  /** The line. */
  children: ReactNode;
};

/**
 * The line, and the mascot that dives along it (dive design D7, living-dive design D4, D5), at one height
 * of the screen, under the list: they pass behind the cards. Its halo is under the line, its wake and
 * itself over it. The scroll alone makes it advance. The line alone with reduced motion.
 */
export function DiveMascot(props: DivingProps) {
  return useReducedMotion() ? props.children : <Diving {...props} />;
}

function Diving({ places, bar, distance, arrived, children }: DivingProps) {
  const { line, light, bottom, mascot } = places;
  const { along, turned, followed } = useAlongLine(distance, line, mascot);
  const seen = useDerivedValue(() => followed.get() && !arrived.get());
  const there = useTurn(seen);
  const { moves } = useAmbient();
  const asleep = useTold(arrived, false);
  // Where the other one sleeps, nobody sees it swim.
  const swims = moves && !asleep;
  const phase = useSwim(distance, { beat: BEAT, moves: swims });
  const wake = useWake(distance, mascot, { line, seen });

  const turn = timingOf('turn');
  /** The halo stays with the one that sleeps, but leaves with the one that dives. */
  const lit = useDerivedValue(() => withTiming(followed.get() ? 1 : 0, turn));
  const around = useAnimatedStyle(() => ({
    opacity: haloAt(darknessAt(light, distance.get())) * lit.get(),
    transform: [
      { translateX: xAt(line, distance.get() + mascot) },
      // The one that sleeps is in the list: it goes up with it when the page is pulled past its end.
      { translateY: Math.min(bottom.y - distance.get(), 0) },
    ],
  }));

  return (
    <>
      <Animated.View
        {...DECORATION}
        testID="dive-halo"
        style={[styles.diving, { top: bar + mascot, left: 0 }, around]}
      >
        <Halo radius={mascot} moves={moves} />
      </Animated.View>
      {children}
      <WakeBubbles wake={wake} bar={bar} />
      <Animated.View
        {...DECORATION}
        testID="dive-mascot"
        style={[
          styles.diving,
          { top: bar + mascot - swimmer.size.height / 2, left: -swimmer.size.width / 2 },
          along,
          there,
        ]}
      >
        <Animated.View testID="dive-mascot-turned" style={turned}>
          <View testID="mascot" style={swimmer.size}>
            <SwimmingBody swimmer={swimmer} phase={phase} ground="dark" testID="mascot" />
            <Eyelid eye={eye!} unit={swimmer.size.width / box.width} moves={swims} />
          </View>
        </Animated.View>
      </Animated.View>
    </>
  );
}

type SleeperProps = {
  /** How far under the top of the bottom its middle is: where the one that dives stops. */
  middle: number;
  height: number;
  arrived: Crossed;
};

/**
 * The mascot asleep where the line ends, larger than the one that dives, alone there. It takes the
 * place of the one that dives once the screen is there, in the same halo, and breathes for a minute at
 * most. With reduced motion it is there from the start, still, with a halo of its own.
 */
export function DiveSleeper({ middle, height, arrived }: SleeperProps) {
  const reducedMotion = useReducedMotion();
  const there = useTurn(arrived);
  const { moves } = useAmbient({ covered: !useTold(arrived, false) });
  const place = [styles.asleep, { top: middle - height / 2 }];
  const mascot = <Mascot pose="asleep" height={height} ground="dark" moves={moves} />;
  return reducedMotion ? (
    <View {...DECORATION} testID="dive-sleeper" style={place}>
      <View testID="dive-halo" style={[styles.behind, { top: height / 2 }]}>
        <Halo radius={middle} moves={null} />
      </View>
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
  behind: {
    position: 'absolute',
    left: '50%',
  },
  asleep: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
