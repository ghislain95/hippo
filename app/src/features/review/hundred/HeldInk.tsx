import { StyleSheet, View } from 'react-native';

import { INK_GROUND } from '@/ui/onPicture';

/**
 * The screen of the review once the ink of a hundredth item has covered it (hundredth-item design D6): the
 * same ink, over all that the review draws. What is written fades, iOS takes the moment away, then this
 * ink goes back in one movement: the review, which is over, is not seen again. No finger goes through it,
 * and VoiceOver reads nothing under it. Drawn last in the screen.
 */
export function HeldInk() {
  return <View testID="review-ink" accessibilityViewIsModal style={styles.ink} />;
}

const styles = StyleSheet.create({
  ink: {
    ...StyleSheet.absoluteFill,
    backgroundColor: INK_GROUND,
  },
});
