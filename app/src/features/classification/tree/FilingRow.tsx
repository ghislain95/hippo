import { Pressable, StyleSheet, View } from 'react-native';

import { filingTexts } from '@/features/classification/filingTexts';
import { CheckCircle } from '@/ui/CheckCircle';
import { categoryColour } from '@/ui/colour';
import { useIndentation } from '@/ui/indentation';
import { itemCount } from '@/ui/itemCount';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { CategoryRowProps } from './CategoryTree';
import { rowLabel } from './labels';
import { RowContent } from './RowContent';

type Props = CategoryRowProps & {
  /** Where it is, read by VoiceOver after its name. */
  place: string | null;
  /** The colour the category displays, that of its box. */
  colour: string;
  /** Whether the item is in it. */
  checked: boolean;
  /** Whether it is the main category of the item. */
  main: boolean;
  onCheck: () => void;
  /** A touch on the row of one that has subcategories, beside its box. */
  onToggle: () => void;
  onMakeMain: () => void;
};

/**
 * A category of « Corriger » (secondary-categories design D8): its box, then what the shelves show of
 * it. One that has subcategories is two controls, its box and the rest of the row, which unfolds it;
 * another is one, checked by a touch anywhere on it. « En principale », on one of the others, is a
 * control of its own at the end, and an action of the box too.
 */
export function FilingRow({
  depth,
  first,
  place,
  colour,
  checked,
  main,
  onCheck,
  onToggle,
  onMakeMain,
  ...content
}: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const paddingLeft = useIndentation(depth);
  const { name, count, badge, expanded } = content;
  const unfolds = expanded !== undefined;
  const another = checked && !main;
  const gap = large ? theme.spacing.sm : theme.spacing.md;
  const minHeight = depth === 0 ? theme.sizes.shelf : theme.sizes.subshelf;
  const background = ({ pressed }: { pressed: boolean }) => ({
    backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
  });

  const said = rowLabel([name, place, main ? filingTexts.mainLabel : null]);
  const shown = rowLabel([badge?.toLowerCase(), itemCount(count)]);
  const box = {
    accessibilityRole: 'checkbox',
    accessibilityState: { checked },
    accessibilityActions: another ? [{ name: 'main', label: filingTexts.makeMain }] : [],
    onAccessibilityAction: onMakeMain,
    onPress: onCheck,
  } as const;
  // The size of the circle does not follow the text: the margin of the row counts on it.
  const circle = (
    <CheckCircle
      checked={checked}
      colour={categoryColour(colour, theme.scheme, theme.colors.accent)}
    />
  );
  const row = {
    accessibilityRole: 'button',
    accessibilityState: { expanded },
    onPress: onToggle,
  } as const;

  return (
    <View
      testID="category"
      style={[
        styles.row,
        {
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <View style={styles.controls}>
        {unfolds ? (
          <Pressable
            {...box}
            accessibilityLabel={said}
            style={(state) => [
              styles.box,
              background(state),
              { minHeight, minWidth: theme.sizes.target, paddingLeft, paddingRight: gap },
            ]}
          >
            {circle}
          </Pressable>
        ) : null}
        <Pressable
          {...(unfolds ? row : box)}
          accessibilityLabel={rowLabel([unfolds ? name : said, unfolds ? place : null, shown])}
          style={(state) => [
            styles.content,
            background(state),
            { gap, minHeight, paddingVertical: theme.spacing.sm, paddingRight: theme.spacing.lg },
            unfolds ? { marginLeft: paddingLeft + theme.sizes.swatch + gap } : { paddingLeft },
          ]}
        >
          {unfolds ? null : circle}
          <RowContent {...content} mark={main ? filingTexts.main : undefined} wraps />
        </Pressable>
      </View>
      {another ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={rowLabel([filingTexts.makeMain, name])}
          onPress={onMakeMain}
          style={(state) => [
            styles.end,
            background(state),
            { minHeight: theme.sizes.target, paddingHorizontal: theme.spacing.lg },
          ]}
        >
          <ThemedText size="callout" weight="semibold" color="accent">
            {filingTexts.makeMain}
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // « En principale » goes under the rest of the row when both do not fit on a line.
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  // A column, never a line that grows: Yoga would measure a line at the whole width, or at none, and
  // « En principale » would always go under it, or crush the name of a deep category.
  controls: {
    flexGrow: 1,
    maxWidth: '100%',
  },
  // Over the margin its row leaves it, as high as the row.
  box: {
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    top: 0,
  },
  content: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  end: {
    justifyContent: 'center',
    marginLeft: 'auto',
  },
});
