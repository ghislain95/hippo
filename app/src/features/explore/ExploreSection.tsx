import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  title: string;
  children: ReactNode;
};

/** A section of Explorer: its heading, then its rows grouped on the surface. */
export function ExploreSection({ title, children }: Props) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <ThemedText
        size="subheading"
        weight="bold"
        accessibilityRole="header"
        style={{ marginHorizontal: theme.spacing.xs }}
      >
        {title}
      </ThemedText>
      <View
        style={[
          styles.group,
          { borderRadius: theme.radius.card, backgroundColor: theme.colors.surface },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    overflow: 'hidden',
  },
});
