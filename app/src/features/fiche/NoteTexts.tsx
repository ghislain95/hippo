import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { notedGround } from '@/ui/colour';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { keeperOf } from './origin';
import { isShown, leftOutText, NOTE_ADDS, plainSpaces } from './texts';

type Item = components['schemas']['Item'];

/**
 * What the capture note adds to the content (RG-155), whole, on ochre: apart from what the source says
 * (RG-145). One text and no heading, so the « Sommaire » has no line for it. Nothing without it, nor in
 * an item an older server answered.
 */
export function NoteAdded({ text }: { text: Item['note_added'] | undefined }) {
  const theme = useTheme();
  if (!isShown(text)) {
    return null;
  }
  return (
    <View
      testID="fiche-note-added"
      style={{
        padding: theme.spacing.md,
        borderRadius: theme.radius.control,
        backgroundColor: notedGround(theme.colors.background),
      }}
    >
      <ThemedText selectable accessibilityLabel={plainSpaces(`${NOTE_ADDS} ${text}`)}>
        <ThemedText weight="bold">{NOTE_ADDS}</ThemedText>
        {` ${text}`}
      </ThemedText>
    </View>
  );
}

/**
 * What the capture note made the AI leave out, under a thin rule after the fiche, and where it still is
 * (RG-155). Nothing without it, nor in an item an older server answered.
 */
export function NoteLeftOut({ item }: { item: Item }) {
  const theme = useTheme();
  if (!isShown(item.note_left_out)) {
    return null;
  }
  const text = leftOutText(item.note_left_out, keeperOf(item));
  return (
    <View
      testID="fiche-note-left-out"
      style={[styles.rule, { paddingTop: theme.spacing.md, borderColor: theme.colors.border }]}
    >
      <ThemedText
        selectable
        size="callout"
        color="textMuted"
        accessibilityLabel={plainSpaces(text)}
      >
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  rule: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
