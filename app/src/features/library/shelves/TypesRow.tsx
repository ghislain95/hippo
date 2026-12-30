import { useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { Place } from '@/features/classification/tree/RowContent';
import { ShelfRow } from '@/features/classification/tree/ShelfRow';
import { transitionOf } from '@/ui/motion/movements';
import { PlusButton, usePlusSize } from '@/ui/PlusButton';

type Props = Omit<ComponentProps<typeof ShelfRow>, 'name' | 'plus'> & {
  /** Opens the creation of a type. */
  onNew: () => void;
};

/** How small the plus is as it comes and leaves. */
const COMES_FROM = 0.5;

/**
 * The line « Types », and while it is unfolded the plus that creates one (signs-and-gestures design D2).
 * The plus is laid over the line, not in it: VoiceOver does not reach a button inside a button. Right
 * after the word, never at the right: a second touch on the arrow would open a creation.
 */
export function TypesRow({ onNew, ...row }: Props) {
  const size = usePlusSize();
  const [place, setPlace] = useState<Place | null>(null);
  const { expanded = false, reducedMotion = false } = row;
  // Back from a search, the line is drawn unfolded before iOS has measured it.
  const isThere = expanded && place !== null;
  return (
    <View>
      <ShelfRow {...row} name="Types" plus={{ room: size, onPlace: setPlace }} />
      <Animated.View
        testID="types-plus"
        pointerEvents={expanded ? 'auto' : 'none'}
        accessibilityElementsHidden={!expanded}
        style={[
          styles.plus,
          {
            width: size,
            height: size,
            left: place?.x ?? 0,
            top: (place?.y ?? 0) - size / 2,
            opacity: isThere ? 1 : 0,
            transform: [{ scale: isThere ? 1 : COMES_FROM }],
          },
          reducedMotion ? null : transitionOf('enter', ['transform', 'opacity']),
        ]}
      >
        <PlusButton label="Nouveau type" onPress={onNew} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  plus: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
  },
});
