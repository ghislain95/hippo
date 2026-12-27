import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useDerivedValue } from 'react-native-reanimated';

import { useSeen } from '@/features/navigation/useSeen';
import { BarButton } from '@/ui/glass/BarButton';
import { FloatingBar } from '@/ui/glass/FloatingBar';
import type { ScrollDistance } from '@/ui/motion/scroll';
import { useCrossed } from '@/ui/motion/useCrossed';
import { useTold } from '@/ui/motion/useTold';
import { useToastRoom } from '@/ui/Toast';

import type { Places } from './places';
import { bottomFrom } from './useArrived';

/** What it is for VoiceOver, and what is written where nothing floats. */
export const TO_SURFACE = 'Remonter à la surface';

type Props = {
  places: Places;
  /** The height of the native bar. */
  bar: number;
  distance: ScrollDistance;
  /** Its height (`useBarHeight`): the page leaves as much free at its end. */
  height: number;
  onHeight: (height: number) => void;
  onPress: () => void;
};

/**
 * « Remonter » (RG-152, living-dive design D6): one pill of dark glass at the bottom of « Plonger », in
 * the middle, once nothing of the first screen is left, and always at the bottom. Neither band nor fade
 * under it: the colour of the water changes with the depth. Over the page and not in it: a leap takes
 * that one away by its opacity, under which iOS draws no glass. What it follows is told here alone: the
 * list is not drawn again.
 */
export function SurfaceButton({ places, bar, distance, height, onHeight, onPress }: Props) {
  const window = useWindowDimensions();
  const from = Math.min(window.height - bar, bottomFrom(places));
  const deep = useTold(useCrossed(useDerivedValue(() => distance.get() - from)), false);
  // As the tabs: still there under a fiche that closes, away under the list of a period, which has them.
  const gone = !useSeen({ under: 'item/[id]' }) || !deep;
  useToastRoom(useSeen() && !gone ? height : 0);
  return (
    <FloatingBar testID="surface-bar" onHeight={onHeight} gone={gone}>
      <View style={styles.middle}>
        <BarButton
          kind="glass"
          ground="dark"
          icon="arrow.up"
          label="Remonter"
          accessibilityLabel={TO_SURFACE}
          alone
          onPress={onPress}
        />
      </View>
    </FloatingBar>
  );
}

const styles = StyleSheet.create({
  /** The pill has the width of its text: around it, the page takes the touches. */
  middle: {
    flex: 1,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
});
