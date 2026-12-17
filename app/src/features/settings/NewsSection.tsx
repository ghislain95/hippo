import { useRouter } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { SettingsSection } from './SettingsSection';
import { newsSectionTexts } from './texts';

/** « Ta veille » (RG-126): the way to the topics and the sources of the watch. */
export function NewsSection() {
  const theme = useTheme();
  const router = useRouter();
  return (
    <SettingsSection title={newsSectionTexts.title}>
      <Pressable
        accessibilityRole="button"
        // Closes the sheet and opens the page in Aujourd'hui, as a failure does.
        onPress={() => router.dismissTo('/(tabs)/(today)/news')}
        style={({ pressed }) => [
          styles.row,
          {
            gap: theme.spacing.md,
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.lg,
            paddingVertical: theme.spacing.md,
            backgroundColor: pressed ? theme.colors.border : undefined,
          },
        ]}
      >
        <ThemedText style={styles.label}>{newsSectionTexts.open}</ThemedText>
        <Icon name="chevron.right" size="body" />
      </Pressable>
    </SettingsSection>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  label: {
    flex: 1,
  },
});
