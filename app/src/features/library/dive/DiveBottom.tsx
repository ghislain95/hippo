import { StyleSheet, View } from 'react-native';

import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { Button } from '@/ui/Button';
import { formatDay } from '@/ui/dates';
import type { Crossed } from '@/ui/motion/useCrossed';
import { useBottomInset } from '@/ui/tabBar';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';

import { bedOf } from './DiveLine';
import { DiveSleeper } from './DiveMascot';
import { ON_DIVE } from './light';
import type { Places } from './places';
import { TO_SURFACE } from './SurfaceButton';

type Props = {
  /** When the oldest item was captured. */
  oldestMs: number;
  now: number;
  /** That of the window under the bar: the screen ends right on it, and the last stop reaches the bar. */
  height: number;
  /** Null at the accessibility sizes: neither line nor mascot, the texts as those of a stop. */
  places: Places | null;
  /** Whether the screen is there. */
  arrived: Crossed;
  /** How much « Remonter » covers of it, over what iOS keeps there; not told with null places. */
  floating: number;
  onSurface: () => void;
};

/**
 * The bottom of « Plonger » (RG-152): the mascot asleep where the line ends, how far back the memory
 * goes; the way back up floats over it (`SurfaceButton`), or ends it at the accessibility sizes.
 */
export function DiveBottom({ oldestMs, now, height, places, arrived, floating, onSurface }: Props) {
  const theme = useTheme();
  const inset = useBottomInset();
  // On one line, whatever the width.
  const day = formatDay(oldestMs, now).replaceAll(' ', NO_BREAK_SPACE);
  const text = [styles.onWater, places === null ? null : styles.centred];
  const texts = (
    <View style={{ gap: theme.spacing.sm }}>
      <Title
        size={places === null ? 'subheading' : 'heading'}
        accessibilityRole="header"
        style={text}
      >
        Le fond de ta mémoire
      </Title>
      <ThemedText style={text}>
        {`Ton plus ancien élément date du${NO_BREAK_SPACE}${day}.`}
      </ThemedText>
    </View>
  );

  const end = theme.spacing.xl + inset;
  if (places === null) {
    return (
      <View
        testID="dive-bottom"
        style={{
          minHeight: height,
          gap: theme.spacing.lg,
          paddingTop: theme.spacing.xl,
          paddingBottom: end,
          paddingHorizontal: theme.spacing.lg,
        }}
      >
        {texts}
        <Button label={TO_SURFACE} ground="dark" onPress={onSurface} />
      </View>
    );
  }
  const bed = bedOf(places);
  return (
    <View
      testID="dive-bottom"
      style={{
        minHeight: height,
        paddingTop: places.mascot + bed.under + theme.spacing.xl,
        paddingBottom: end + floating,
        paddingHorizontal: theme.spacing.xxl,
      }}
    >
      <DiveSleeper middle={places.mascot} height={bed.height} arrived={arrived} />
      {texts}
    </View>
  );
}

const styles = StyleSheet.create({
  onWater: {
    color: ON_DIVE,
  },
  centred: {
    textAlign: 'center',
  },
});
