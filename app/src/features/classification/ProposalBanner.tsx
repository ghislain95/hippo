import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  /** That the AI proposed it, and what accepts it. */
  text: string;
  /** Why the AI proposed it, in its words; null when it did not say. */
  reason?: string | null;
};

/** Above the fields of a proposal: who wrote it, what accepts it. */
export function ProposalBanner({ text, reason = null }: Props) {
  const theme = useTheme();
  const quoted = reason?.trim() ?? '';
  return (
    <View
      style={[
        styles.banner,
        {
          gap: theme.spacing.xs,
          padding: theme.spacing.md,
          borderRadius: theme.radius.control,
          borderColor: theme.colors.warning,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <ThemedText size="callout">{text}</ThemedText>
      {quoted === '' ? null : (
        <ThemedText size="callout" color="textMuted">
          {`« ${quoted} »`}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});
