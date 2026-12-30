import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { Inked } from '@/ui/motion/Inked';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { Anchor, useAnchorTitle } from './Anchor';
import { EditLink } from './EditLink';
import { FoldedPart } from './FoldedPart';
import { isShown, noteTexts } from './texts';

type Item = components['schemas']['Item'];

type Props = {
  item: Pick<Item, 'kind' | 'user_note'>;
  onEdit: () => void;
};

/**
 * The capture note of an item, or the text of a note item (RG-03), whole and selectable: the
 * fiche never cuts it (RG-45). « Modifier » opens the sheet « Ma note »; without a note, the menu
 * does.
 */
export function ItemText({ item, onEdit }: Props) {
  const { spacing } = useTheme();
  const text = isShown(item.user_note) ? item.user_note : null;
  return (
    <FoldedPart open={text !== null} gap={spacing.lg}>
      {text === null ? null : <Note text={text} isNote={item.kind === 'note'} onEdit={onEdit} />}
    </FoldedPart>
  );
}

type NoteProps = {
  text: string;
  /** The text of a note item, and not what was said of another as it was captured. */
  isNote: boolean;
  onEdit: () => void;
};

function Note({ text, isNote, onEdit }: NoteProps) {
  const theme = useTheme();
  return (
    <Anchor
      id="note"
      enters
      style={{
        gap: theme.spacing.xs,
        padding: theme.spacing.lg,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.surface,
      }}
    >
      <View style={[styles.row, { gap: theme.spacing.sm }]}>
        <Heading title={isNote ? noteTexts.note : noteTexts.capture} />
        <EditLink label={isNote ? noteTexts.editNote : noteTexts.editCapture} onPress={onEdit} />
      </View>
      <Inked>
        <ThemedText selectable>{text}</ThemedText>
      </Inked>
    </Anchor>
  );
}

/** Its own component: the « Sommaire » finds it through the anchor around it. */
function Heading({ title }: { title: string }) {
  return (
    <ThemedText
      ref={useAnchorTitle()}
      size="callout"
      weight="semibold"
      accessibilityRole="header"
      style={styles.heading}
    >
      {title}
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
  },
});
