import { StyleSheet } from 'react-native';

import { Pressable } from '@/ui/motion/Pressable';

import { bottleSizes } from './sceneSizes';

/** What the bottle is called, and the title of what it gives back. */
export const BOTTLE_NAME = 'Une bouteille à la mer';

type Props = {
  unit: number;
  /** Whether its card is unfolded under the scene. */
  open: boolean;
  /** The colour of its drop: what is written on the sky that is behind it. */
  colour: string;
  onPress: () => void;
  /** A finger is on it, or has left it: the drawing gives way, not this empty place. */
  onHeld: (held: boolean) => void;
};

/**
 * The place of the bottle over the water (sea-fantasies design D2), in the view of the water as
 * `ScenePress`: the drawing is behind the front wave, and takes no finger. This one is a control, that
 * VoiceOver reads.
 */
export function BottlePress({ unit, open, colour, onPress, onHeld }: Props) {
  const { left, width, height } = bottleSizes(unit).place;
  return (
    <Pressable
      testID="scene-bottle-press"
      accessibilityRole="button"
      accessibilityLabel={BOTTLE_NAME}
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      onPressIn={() => onHeld(true)}
      onPressOut={() => onHeld(false)}
      drop={colour}
      givesWay={false}
      style={[styles.place, { left, top: -height, width, height, borderRadius: height / 2 }]}
    />
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
  },
});
