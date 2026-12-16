import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Badge } from '@/ui/Badge';
import { ContextMenu, type MenuAction } from '@/ui/ContextMenu';
import { useIndentation } from '@/ui/indentation';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  name: string;
  count: number;
  label: string;
  onPress: () => void;
  /** The gestures of the row: its context menu and its accessibility actions (design D4). */
  actions: MenuAction[];
  /** The AI's reason, above the menu of a proposal. */
  menuTitle?: string;
  /** « Proposée » or « Proposé ». */
  badge?: string;
  /** How many categories are above it, for a row of their tree. */
  depth?: number;
  /** The first row of its group, without a line above it. */
  first?: boolean;
  /** Before the name: the icon of a category. */
  leading?: ReactNode;
};

/** A row of Explorer: a touch opens the library on it, a long press its gestures. */
export function ExploreRow({
  name,
  count,
  label,
  onPress,
  actions,
  menuTitle,
  badge,
  depth = 0,
  first = false,
  leading,
}: Props) {
  const theme = useTheme();
  const paddingLeft = useIndentation(depth);
  // Not a style function: the link of the context menu merges the row's props and drops a style
  // given as a function (seen on the simulator), so the pressed state is kept here.
  const [pressed, setPressed] = useState(false);

  return (
    <ContextMenu actions={actions} title={menuTitle}>
      <Pressable
        // `role`, not `accessibilityRole`: the link of the context menu passes `role="link"` to
        // the row, and a prop of the row itself wins over it.
        role="button"
        accessibilityLabel={label}
        {...menuAccessibility(actions)}
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        // Flattened: the menu's link (a Radix `Slot`) drops a style array (seen on the simulator).
        style={StyleSheet.flatten([
          styles.row,
          {
            gap: theme.spacing.md,
            minHeight: theme.sizes.target,
            paddingVertical: theme.spacing.md,
            paddingRight: theme.spacing.lg,
            paddingLeft,
            borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
            borderTopColor: theme.colors.border,
            backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
          },
        ])}
      >
        {leading}
        <ThemedText style={styles.name}>{name}</ThemedText>
        {badge === undefined ? null : <Badge label={badge} color="warning" />}
        <ThemedText size="callout" color="textMuted" style={styles.count}>
          {String(count)}
        </ThemedText>
      </Pressable>
    </ContextMenu>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  name: {
    flexShrink: 1,
  },
  count: {
    marginLeft: 'auto',
  },
});
