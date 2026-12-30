import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { ON_WATER, type Look } from '@/features/today/scene/moments';
import { Moon } from '@/ui/art/Moon';
import { moonAt } from '@/ui/art/moonPhase';
import { mix } from '@/ui/colour';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { moonIn, moonSizes, nightSizes } from './nightSizes';

type Props = {
  look: Look;
  /** The sky it may take, from the two ends of the frame it is in: under the lines of the top, over the far sea. */
  top: number;
  bottom: number;
};

/**
 * The moon of the evening on the night of the review (sea-fantasies design D5), beside the mascot, its name
 * under it, which VoiceOver reads. It comes with the night, and does not move. How much room it has is what
 * the texts leave: it is told once laid out, before the night rises.
 */
export function NightMoon({ look, top, bottom }: Props) {
  const { textSizes } = useTheme();
  const window = useWindowDimensions();
  // The one the night rises at: it does not turn while it is looked at.
  const [phase] = useState(() => moonAt(Date.now()));
  const [laidOut, setLaidOut] = useState<{ room?: number; name?: number }>({});
  const { left, width, most } = moonSizes(window);
  const { awake, under } = nightSizes(window);
  const {
    // Until then, the least the texts can leave, and a name of one line.
    room = awake - under - bottom,
    name = 1.2 * textSizes.caption * window.fontScale,
  } = laidOut;
  const place = moonIn({ most, room, name });
  return (
    <View
      testID="night-moon"
      onLayout={({ nativeEvent: { layout } }) =>
        setLaidOut((before) => ({ ...before, room: layout.height }))
      }
      style={[styles.sky, { top, bottom, left, width }]}
    >
      <View
        testID="night-moon-disc"
        style={[styles.part, { top: place.top, left: (width - place.size) / 2, width: place.size }]}
      >
        <Moon
          phase={phase}
          size={place.size}
          colour={look.sun}
          sky={mix(look.sky.top, look.sky.horizon, 0.5)}
        />
      </View>
      <ThemedText
        testID="night-moon-name"
        size="caption"
        accessibilityLabel={`Lune : ${phase.name.toLowerCase()}`}
        onLayout={({ nativeEvent: { layout } }) =>
          setLaidOut((before) => ({ ...before, name: layout.height }))
        }
        style={[styles.part, styles.name, { top: place.nameTop }]}
      >
        {phase.name}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  sky: {
    position: 'absolute',
  },
  part: {
    position: 'absolute',
  },
  name: {
    color: ON_WATER,
    left: 0,
    right: 0,
    textAlign: 'center',
  },
});
