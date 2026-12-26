import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { Mascot } from '@/ui/art/Mascot';
import { movements, transitionOf, yawnOf } from '@/ui/motion/movements';

import type { nightSizes } from './nightSizes';
import { RISES_MS } from './useNightfall';

/** After the night starts to rise, and after it is first drawn, when the mascot starts to stretch (ms). */
const YAWNS_MS = RISES_MS + 1_300;
const SLEEPS_MS = YAWNS_MS + movements.yawn.duration;

const turn = transitionOf('turn', 'opacity');

type Props = {
  sizes: ReturnType<typeof nightSizes>;
  /** It is awake as the night rises, stretches, then falls asleep; asleep from the start otherwise. */
  fallsAsleep: boolean;
  /** What `useAmbient` answers for the whole night. */
  moves: boolean;
};

/**
 * The mascot on the water of the night (living-review design D8), in the frame it is given: in its
 * middle, its tail in the water. The one that sleeps takes the place of the one that is awake in a
 * `turn`; it is then alone.
 */
export function NightMascot({ sizes, fallsAsleep, moves }: Props) {
  const [falling, setFalling] = useState<'awake' | 'turns' | 'asleep'>('awake');
  // A setting of iOS turned on meanwhile stops it all: it sleeps.
  const mood = fallsAsleep ? falling : 'asleep';
  useEffect(() => {
    if (!fallsAsleep) {
      return;
    }
    const timers = [
      setTimeout(() => setFalling('turns'), SLEEPS_MS),
      setTimeout(() => setFalling('asleep'), SLEEPS_MS + movements.turn.duration),
    ];
    return () => timers.forEach(clearTimeout);
  }, [fallsAsleep]);

  const place = [styles.place, { bottom: -sizes.under }];
  const awake = mood === 'awake';
  return (
    <>
      {mood === 'asleep' ? null : (
        <Animated.View testID="night-awake" style={[place, { opacity: awake ? 1 : 0 }, turn]}>
          <Animated.View testID="night-yawn" style={[styles.yawn, yawnOf(YAWNS_MS)]}>
            <Mascot pose="awake" height={sizes.awake} ground="dark" moves={moves && awake} />
          </Animated.View>
        </Animated.View>
      )}
      {/* There from the start: its image is ready when it has to show. */}
      <Animated.View testID="night-asleep" style={[place, { opacity: awake ? 0 : 1 }, turn]}>
        <Mascot pose="asleep" height={sizes.asleep} ground="dark" moves={moves && !awake} />
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  place: {
    alignItems: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
  },
  // It stretches from the water up.
  yawn: {
    transformOrigin: '50% 90%',
  },
});
