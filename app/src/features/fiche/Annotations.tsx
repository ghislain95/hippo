import { StyleSheet, View } from 'react-native';

import { Fold } from '@/ui/motion/Fold';
import { Inked } from '@/ui/motion/Inked';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { Anchor, useAnchorTitle } from './Anchor';
import { EditLink } from './EditLink';
import { FoldedPart } from './FoldedPart';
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
  const { spacing } = useTheme();
  const text = isShown(annotations) ? annotations : null;
  return (
    <>
      <Fold open={text === null} gap={spacing.lg}>
        <AddLink onPress={onEdit} />
      </Fold>
      <FoldedPart open={text !== null} gap={spacing.lg}>
        {text === null ? null : <Card text={text} onEdit={onEdit} />}
      </FoldedPart>
    </>
  );
}

function AddLink({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={annotationTexts.addLabel}
      onPress={onPress}
      drop={null}
      style={({ pressed }) => ({
        justifyContent: 'center',
        minHeight: theme.sizes.target,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <ThemedText color="accent" weight="semibold">
        {annotationTexts.add}
      </ThemedText>
    </Pressable>
  );
}

function Card({ text, onEdit }: { text: string; onEdit: () => void }) {
  const theme = useTheme();
  return (
    <Anchor
      id="annotations"
      enters
      style={{
        gap: theme.spacing.xs,
        padding: theme.spacing.lg,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.surface,
      }}
    >
      <View style={[styles.row, { gap: theme.spacing.sm }]}>
        <Heading />
        <EditLink label={annotationTexts.editLabel} onPress={onEdit} />
      </View>
      <Inked>
        <ThemedText selectable>{text}</ThemedText>
      </Inked>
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
