import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  title?: string;
  children: ReactNode;
  /** Said under the group, in red: why it cannot be sent. */
  error?: string | null;
  /** Said under the group. */
  footnote?: string;
};

/** A group of a sheet: its title, its rows on the surface, then its error and its footnote. */
export function FormSection({ title, children, error, footnote }: Props) {
  const theme = useTheme();
  const aside = { marginHorizontal: theme.spacing.lg };
  return (
    <View style={{ gap: theme.spacing.xs }}>
      {title === undefined ? null : (
        <ThemedText size="caption" color="textMuted" style={aside}>
          {title}
        </ThemedText>
      )}
      <View
        style={[
          styles.group,
          { borderRadius: theme.radius.control, backgroundColor: theme.colors.surface },
        ]}
      >
        {children}
      </View>
      {error === null || error === undefined ? null : (
        <ThemedText size="caption" color="danger" style={aside}>
          {error}
        </ThemedText>
      )}
      {footnote === undefined ? null : (
        <ThemedText size="caption" color="textMuted" style={aside}>
          {footnote}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    overflow: 'hidden',
  },
});
