import { StyleSheet, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { itemCount } from '@/ui/itemCount';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { PINNED_BAND, type Band } from './bands';

/** The title of a band, its number of items in all (RG-131). It scrolls with its rows. */
export function BandTitle({ band }: { band: Band }) {
  const theme = useTheme();
  return (
    <View
      testID="band"
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${band.title}, ${itemCount(band.count)}`}
      style={[
        styles.title,
        {
          gap: theme.spacing.xs,
          paddingTop: theme.spacing.lg,
          paddingBottom: theme.spacing.sm,
          paddingHorizontal: theme.spacing.xs,
        },
      ]}
    >
      {band.key === PINNED_BAND ? <Icon name="pin.fill" /> : null}
      <ThemedText size="callout" weight="semibold" color="textMuted" style={styles.name}>
        {band.title}
      </ThemedText>
      <ThemedText size="callout" color="textMuted">
        {String(band.count)}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  name: {
    flex: 1,
  },
});
