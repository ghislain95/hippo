import { StyleSheet, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { Button } from '@/ui/Button';
import { formatDay } from '@/ui/dates';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';

import { bedOf } from './DiveLine';
import { DiveSleeper } from './DiveMascot';
import { ON_DIVE } from './light';
import type { Places } from './places';

type Props = {
  /** When the oldest item was captured. */
  oldestMs: number;
  now: number;
  /** That of the window under the bar: the screen ends right on it, and the last stop reaches the bar. */
  height: number;
  /** Null at the accessibility sizes: neither line nor mascot, the texts as those of a stop. */
  places: Places | null;
  /** Whether the screen is there. */
  arrived: Pick<SharedValue<boolean>, 'get'>;
  onSurface: () => void;
};

/**
 * The bottom of « Plonger » (RG-152): the mascot asleep where the line ends, how far back the memory
 * goes, and the way back up.
 */
export function DiveBottom({ oldestMs, now, height, places, arrived, onSurface }: Props) {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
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
      <View style={{ paddingTop: theme.spacing.lg }}>
        <Button label="Remonter à la surface" ground="dark" onPress={onSurface} />
      </View>
    </View>
  );

  const page = { minHeight: height, paddingBottom: theme.spacing.xl + bottom };
  if (places === null) {
    return (
      <View
        testID="dive-bottom"
        style={[page, { paddingTop: theme.spacing.xl, paddingHorizontal: theme.spacing.lg }]}
      >
        {texts}
      </View>
    );
  }
  const bed = bedOf(places);
  return (
    <View
      testID="dive-bottom"
      style={[
        page,
        {
          paddingTop: places.mascot + bed.under + theme.spacing.xl,
          paddingHorizontal: theme.spacing.xxl,
        },
      ]}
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
