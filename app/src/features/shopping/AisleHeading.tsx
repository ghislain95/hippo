import { StyleSheet, View } from 'react-native';

import { DECORATION } from '@/ui/art/decoration';
import { Icon } from '@/ui/Icon';
import { RollingNumber } from '@/ui/motion/RollingNumber';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';

import { aisleLook } from './aisleLooks';
import type { Aisle } from './aisles';
import { aisleTitles } from './texts';

/** The title of an aisle: its sign on its colour, and how many of its rows are left (design D4). */
export function AisleHeading({ aisle, count }: { aisle: Aisle; count: number }) {
  const { spacing, sizes, radius } = useTheme();
  const { icon, fill, on } = aisleLook(aisle);
  return (
    <View style={[styles.heading, { gap: spacing.sm, paddingBottom: spacing.xs }]}>
      <View
        {...DECORATION}
        testID="aisle-icon"
        style={[
          styles.plate,
          {
            width: sizes.chip,
            height: sizes.chip,
            borderRadius: radius.control,
            backgroundColor: fill,
          },
        ]}
      >
        {/* `fixed`, as its plate. */}
        <Icon name={icon} size="body" tintColor={on} fixed />
      </View>
      <Title size="body" accessibilityRole="header" style={styles.title}>
        {aisleTitles[aisle]}
      </Title>
      {/* For the eye: VoiceOver reads the title alone, then the rows. */}
      <View {...DECORATION} testID="aisle-count">
        <RollingNumber value={count} size="callout" color="textMuted" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  plate: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
  },
});
