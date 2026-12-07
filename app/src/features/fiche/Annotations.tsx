import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { annotationTexts } from './texts';

type Props = {
  annotations: string | null;
  onEdit: () => void;
};

/**
 * The user's annotations under the fiche (E2, E4, RG-78): « Mes annotations » with their text and
 * « Modifier », or « ＋ Ajouter une annotation ». Both open the annotations sheet.
 */
export function Annotations({ annotations, onEdit }: Props) {
  const theme = useTheme();
  const text = annotations?.trim() ? annotations : null;
  if (text === null) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={annotationTexts.addLabel}
        onPress={onEdit}
        style={{ justifyContent: 'center', minHeight: theme.sizes.target }}
      >
        <ThemedText color="accent" weight="semibold">
          {annotationTexts.add}
        </ThemedText>
      </Pressable>
    );
  }
  return (
    <View
      style={{
        gap: theme.spacing.xs,
        padding: theme.spacing.lg,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.surface,
      }}
    >
      <View style={[styles.row, { gap: theme.spacing.sm }]}>
        <ThemedText
          size="caption"
          weight="semibold"
          color="textMuted"
          accessibilityRole="header"
          style={styles.heading}
        >
          {annotationTexts.heading}
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={annotationTexts.editLabel}
          onPress={onEdit}
          style={{ justifyContent: 'center', minHeight: theme.sizes.target }}
        >
          <ThemedText size="callout" color="accent">
            {annotationTexts.edit}
          </ThemedText>
        </Pressable>
      </View>
      <ThemedText selectable>{text}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  heading: {
    flex: 1,
    textTransform: 'uppercase',
  },
});
