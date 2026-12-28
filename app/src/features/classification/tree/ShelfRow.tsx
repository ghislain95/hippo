import { useState, type Ref } from 'react';
import { StyleSheet, type ViewInstance } from 'react-native';

import { ContextMenu, type MenuAction } from '@/ui/ContextMenu';
import { useIndentation } from '@/ui/indentation';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { RowContent, type RowContentProps } from './RowContent';

type Props = RowContentProps & {
  testID?: string;
  label: string;
  onPress: () => void;
  ref?: Ref<ViewInstance>;
  /**
   * The gestures of the row: its context menu and its accessibility actions (explore design D4). Greyed
   * while they are still to come.
   */
  actions?: MenuAction[];
  /** The AI's reason, above the menu of a proposal. */
  menuTitle?: string;
  /** How many categories are above it, for a row of their tree. */
  depth?: number;
  /** The first row of its surface, without a line above it. */
  first?: boolean;
  /** « Tout Dev »: opens what the row above it unfolds. */
  accent?: boolean;
};

/** A row of the shelves: a touch unfolds it or opens its list, a long press its gestures. */
export function ShelfRow({
  ref,
  testID,
  label,
  onPress,
  actions,
  menuTitle,
  depth = 0,
  first = false,
  accent = false,
  ...content
}: Props) {
  const theme = useTheme();
  const paddingLeft = useIndentation(depth);
  // Not a style function: the link of the context menu merges the row's props and drops a style
  // given as a function (seen on the simulator), so the pressed state is kept here.
  const [pressed, setPressed] = useState(false);
  const large = useAccessibilityTextSize();
  const { expanded } = content;

  return (
    <ContextMenu actions={actions} title={menuTitle}>
      <Pressable
        ref={ref}
        testID={testID}
        // `role`, not `accessibilityRole`: the link of the context menu passes `role="link"` to
        // the row, and a prop of the row itself wins over it.
        role="button"
        accessibilityLabel={label}
        accessibilityState={expanded === undefined ? undefined : { expanded }}
        {...menuAccessibility(actions)}
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        // Flattened: the menu's link (a Radix `Slot`) drops a style array (seen on the simulator).
        style={StyleSheet.flatten([
          styles.row,
          {
            gap: large ? theme.spacing.sm : theme.spacing.md,
            minHeight: depth === 0 ? theme.sizes.shelf : theme.sizes.subshelf,
            paddingVertical: theme.spacing.sm,
            paddingRight: theme.spacing.lg,
            paddingLeft,
            borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
            borderTopColor: theme.colors.border,
            backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
          },
        ])}
      >
        <RowContent {...content} color={accent ? 'accent' : 'text'} />
      </Pressable>
    </ContextMenu>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
