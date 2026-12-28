import { useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Place } from '@/features/classification/tree/RowContent';
import { ShelfRow } from '@/features/classification/tree/ShelfRow';
import { PlusButton, usePlusSize } from '@/ui/PlusButton';

type Props = Omit<ComponentProps<typeof ShelfRow>, 'name' | 'plus'> & {
  /** Opens the creation of a type. */
  onNew: () => void;
};

/**
 * The line « Types », and while it is unfolded the plus that creates one (signs-and-gestures design D2).
 * The plus is laid over the line, not in it: VoiceOver does not reach a button inside a button. Right
 * after the word, never at the right: a second touch on the arrow would open a creation.
 */
export function TypesRow({ onNew, ...row }: Props) {
  const size = usePlusSize();
  const [place, setPlace] = useState<Place | null>(null);
  return (
    <View>
      <ShelfRow {...row} name="Types" plus={{ room: size, onPlace: setPlace }} />
      {row.expanded === true ? (
        <View
          testID="types-plus"
          style={[
            styles.plus,
            {
              width: size,
              height: size,
              left: place?.x ?? 0,
              top: (place?.y ?? 0) - size / 2,
              // Back from a search, the line is drawn unfolded before iOS has measured it.
              opacity: place === null ? 0 : 1,
            },
          ]}
        >
          <PlusButton label="Nouveau type" onPress={onNew} />
        </View>
      ) : null}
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
