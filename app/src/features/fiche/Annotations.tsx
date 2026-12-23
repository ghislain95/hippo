import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { Anchor, useAnchorTitle } from './Anchor';
import { annotationTexts, isShown } from './texts';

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
  if (!isShown(annotations)) {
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
    <Anchor
      id="annotations"
      style={{
        gap: theme.spacing.xs,
        padding: theme.spacing.lg,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.surface,
      }}
    >
      <View style={[styles.row, { gap: theme.spacing.sm }]}>
        <Heading />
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
      <ThemedText selectable>{annotations}</ThemedText>
    </Anchor>
  );
}

/** Its own component: the « Sommaire » finds it through the anchor around it. */
function Heading() {
  return (
    <ThemedText
      ref={useAnchorTitle()}
      size="caption"
      weight="semibold"
      color="textMuted"
      accessibilityRole="header"
      style={styles.heading}
    >
      {annotationTexts.heading}
    </ThemedText>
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
