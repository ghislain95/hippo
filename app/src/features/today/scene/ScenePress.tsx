import { Pressable, StyleSheet } from 'react-native';

import { DECORATION } from '@/ui/art/decoration';

/** The least a finger can aim at, in points. */
const LEAST = 44;

type Props = {
  /** The middle of the mascot, from the right of the water; what shows of it over the water. */
  across: number;
  width: number;
  height: number;
  onPress: () => void;
};

/**
 * The place of the mascot over the water, for a finger (living-today design D4): in the view of the
 * water, right above it. No control, so not `ui/motion/Pressable`: it does not give way, it opens nothing,
 * and VoiceOver does not meet it. A scroll that starts there takes the finger back.
 */
export function ScenePress({ across, width, height, onPress }: Props) {
  const [wide, tall] = [Math.max(width, LEAST), Math.max(height, LEAST)];
  return (
    <Pressable
      {...DECORATION}
      pointerEvents="auto"
      accessible={false}
      testID="scene-press"
      onPress={onPress}
      style={[styles.place, { top: -tall, right: across - wide / 2, width: wide, height: tall }]}
    />
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
  },
});
