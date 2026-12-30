import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { WaitWave } from '@/ui/art/WaitWave';
import { Icon, type IconName } from '@/ui/Icon';
import { transitionOf } from '@/ui/motion/movements';
import { useReducedMotion } from '@/ui/useReducedMotion';

type Props = {
  icon: IconName;
  /** What it does is running: the sign of a wait takes the place of its icon. */
  busy: boolean;
  colour: string;
  /** Of its place, in points, the same for both: the words beside it never move. */
  width: number;
  /** On a plate, which does not grow with the text size. */
  fixed?: boolean;
};

const transition = transitionOf('turn', 'opacity');

/** The icon of what does something, or the sign of a wait while it runs. */
export function ActionSign({ icon, busy, colour, width, fixed }: Props) {
  const reducedMotion = useReducedMotion();
  return (
    <View testID="action-icon" style={[styles.place, { width }]}>
      <Animated.View
        testID="action-symbol"
        style={[{ opacity: busy ? 0 : 1 }, reducedMotion ? null : transition]}
      >
        <Icon name={icon} size="body" tintColor={colour} fixed={fixed} />
      </Animated.View>
      {busy ? (
        <View testID="action-wait" style={[StyleSheet.absoluteFill, styles.place]}>
          <WaitWave size="small" colour={colour} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
