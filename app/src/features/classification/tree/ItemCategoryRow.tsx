import type { Ref } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type ViewInstance,
} from 'react-native';

import { filingTexts } from '@/features/classification/filingTexts';
import { useArrivals } from '@/features/classification/useArrivals';
import { Badge } from '@/ui/Badge';
import { CheckCircle } from '@/ui/CheckCircle';
import { categoryColour } from '@/ui/colour';
import { FoldArrow } from '@/ui/FoldArrow';
import { useIndentation } from '@/ui/indentation';
import { itemCount } from '@/ui/itemCount';
import { Arrival } from '@/ui/motion/Arrival';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import type { CategoryRowProps } from './CategoryTree';
import { rowLabel } from './labels';
import { RowContent } from './RowContent';

type Props = CategoryRowProps & {
  ref?: Ref<ViewInstance>;
  /** Where it is, read by VoiceOver after its name. */
  place: string | null;
  /** The same, written under its name: a category out of its tree. */
  path?: string | null;
  /** The colour the category displays, that of its plus. */
  colour: string;
  /** Whether the item is in it. */
  checked: boolean;
  /** Whether it is the main category of the item. */
  main: boolean;
  /** A touch on its name: the item goes there. */
  onMove: () => void;
  /** A touch on its plus, or its check: the item is there too, or no longer. */
  onCheck: () => void;
  /** A touch on its arrow, of one that has subcategories. */
  onFold: () => void;
  /** VoiceOver's alone: a finger touches the name. */
  onMakeMain: () => void;
  /** Created in the sheet: VoiceOver says it. */
  isNew: boolean;
  /** Muted, and chooses nothing; its arrow still answers. */
  disabled: boolean;
};

/**
 * A category an item can be filed in (filing-sheet design D3, category-card design D8): its name, its
 * arrow, then its plus at the very end, each a target that does one thing. The main one says so in place
 * of its plus: it is taken out by its chip. VoiceOver finds one element, the row: a double tap moves the
 * item there, and the rest are its actions.
 */
export function ItemCategoryRow({
  ref,
  depth,
  first,
  place,
  path,
  colour,
  checked,
  main,
  onMove,
  onCheck,
  onFold,
  onMakeMain,
  isNew,
  disabled,
  ...content
}: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const paddingLeft = useIndentation(depth);
  const { name, count, badge, expanded, reducedMotion = false } = content;
  const { target } = theme.sizes;
  // At its end, « Principale » and the plus take the place of one another.
  const arrivals = useArrivals();
  const gap = large ? theme.spacing.sm : theme.spacing.md;
  const minHeight = depth === 0 ? theme.sizes.shelf : theme.sizes.subshelf;
  const background = ({ pressed }: { pressed: boolean }) => ({
    backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
  });

  const gestures: Record<string, () => void> = { check: onCheck, main: onMakeMain, fold: onFold };
  const actions = [
    ...(disabled
      ? []
      : [{ name: 'check', label: checked ? filingTexts.takeOut : filingTexts.add }]),
    ...(checked && !main && !disabled ? [{ name: 'main', label: filingTexts.makeMain }] : []),
    ...(expanded === undefined
      ? []
      : [{ name: 'fold', label: expanded ? filingTexts.fold : filingTexts.unfold }]),
  ];

  return (
    <View
      ref={ref}
      testID="category"
      accessible
      accessibilityRole="button"
      accessibilityLabel={rowLabel([
        name,
        place,
        isNew ? filingTexts.isNew : null,
        main ? filingTexts.mainLabel : null,
        badge?.toLowerCase(),
        itemCount(count),
      ])}
      accessibilityState={{ checked, expanded, disabled }}
      accessibilityActions={actions}
      onAccessibilityAction={({ nativeEvent }: AccessibilityActionEvent) =>
        gestures[nativeEvent.actionName]?.()
      }
      onAccessibilityTap={disabled ? undefined : onMove}
      style={[
        styles.row,
        {
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <Pressable
        testID="category-name"
        accessible={false}
        disabled={disabled}
        onPress={onMove}
        style={(state) => [
          styles.name,
          background(state),
          {
            gap,
            minHeight,
            paddingLeft,
            paddingVertical: theme.spacing.sm,
            // Without an arrow, its room: the numbers stay under each other.
            paddingRight: expanded !== undefined ? 0 : large || main ? theme.spacing.sm : target,
          },
        ]}
      >
        <RowContent
          {...content}
          color={disabled ? 'textMuted' : 'text'}
          arrow={false}
          // At these sizes, there is no room for it at the end.
          mark={main && large ? filingTexts.main : undefined}
          path={path}
          wraps
        />
      </Pressable>
      {expanded === undefined ? null : (
        <Pressable
          testID="category-arrow"
          accessible={false}
          onPress={onFold}
          style={(state) => [styles.arrow, background(state), { width: target }]}
        >
          <FoldArrow expanded={expanded} reducedMotion={reducedMotion} />
        </Pressable>
      )}
      {main ? (
        large ? null : (
          <View style={[styles.end, { paddingRight: theme.spacing.lg }]}>
            <Arrival {...arrivals}>
              <Badge label={filingTexts.main} color="accent" />
            </Arrival>
          </View>
        )
      ) : (
        <Pressable
          testID="category-plus"
          accessible={false}
          disabled={disabled}
          onPress={onCheck}
          style={(state) => [
            styles.end,
            background(state),
            {
              minWidth: target,
              paddingLeft: theme.spacing.sm,
              paddingRight: theme.spacing.lg,
            },
          ]}
        >
          <Arrival {...arrivals}>
            <CheckCircle
              checked={checked}
              colour={categoryColour(colour, theme.scheme, theme.colors.accent)}
              empty="plus"
            />
          </Arrival>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Its three targets are as high as it is.
  row: {
    alignItems: 'stretch',
    flexDirection: 'row',
  },
  end: {
    justifyContent: 'center',
  },
  name: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
  },
  arrow: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
