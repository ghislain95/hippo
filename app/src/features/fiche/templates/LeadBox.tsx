import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { FicheText } from './FicheText';

type Props = {
  /** Its heading: « TL;DR », « Astuce », « L'idée ». */
  title: string;
  text: string;
};

/** The box that opens a fiche: a small accent heading, then the fiche's text. */
export function LeadBox({ title, text }: Props) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.box,
        {
          gap: theme.spacing.xs,
          padding: theme.spacing.lg,
          borderRadius: theme.radius.card,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <ThemedText size="caption" weight="bold" color="accent" accessibilityRole="header">
        {title}
      </ThemedText>
      <FicheText text={text} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});
