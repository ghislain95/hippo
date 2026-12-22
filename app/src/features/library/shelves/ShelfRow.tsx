import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Badge } from '@/ui/Badge';
import { ContextMenu, type MenuAction } from '@/ui/ContextMenu';
import { FoldArrow } from '@/ui/FoldArrow';
import { useIndentation } from '@/ui/indentation';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  testID?: string;
  name: string;
  /** Null when it is not known. */
  count: number | null;
  label: string;
  onPress: () => void;
  /** The gestures of the row: its context menu and its accessibility actions (explore design D4). */
  actions?: MenuAction[];
  /** The AI's reason, above the menu of a proposal. */
  menuTitle?: string;
  /** « Proposée », or the proposals a folded row hides. */
  badge?: string;
  /** How many categories are above it, for a row of their tree. */
  depth?: number;
  /** The first row of its surface, without a line above it. */
  first?: boolean;
  /** Before the name: the icon of a category, a symbol. */
  leading?: ReactNode;
  /** Whether it is unfolded; undefined for a row that does not unfold. */
  expanded?: boolean;
  reducedMotion?: boolean;
  /** « Tout Dev »: opens what the row above it unfolds. */
  accent?: boolean;
};

const NO_ACTION: MenuAction[] = [];

/** A row of the shelves: a touch unfolds it or opens its list, a long press its gestures. */
export function ShelfRow({
  testID,
  name,
  count,
  label,
  onPress,
  actions = NO_ACTION,
  menuTitle,
  badge,
  depth = 0,
  first = false,
  leading,
  expanded,
  reducedMotion = false,
  accent = false,
}: Props) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const paddingLeft = useIndentation(depth);
  // Not a style function: the link of the context menu merges the row's props and drops a style
  // given as a function (seen on the simulator), so the pressed state is kept here.
  const [pressed, setPressed] = useState(false);
  const large = useAccessibilityTextSize();
  const unfolds = expanded !== undefined;

  const texts = (
    <>
      <ThemedText
        weight={expanded === true ? 'semibold' : 'regular'}
        color={accent ? 'accent' : 'text'}
        style={styles.name}
      >
        {name}
      </ThemedText>
      {badge === undefined || large ? null : <Badge label={badge} color="warning" />}
      {count === null ? null : (
        <ThemedText size="callout" color="textMuted" style={styles.count}>
          {String(count)}
        </ThemedText>
      )}
      {badge === undefined || !large ? null : (
        <View testID="shelf-badge" style={styles.underName}>
          <Badge label={badge} color="warning" />
        </View>
      )}
    </>
  );

  return (
    <ContextMenu actions={actions} title={menuTitle}>
      <Pressable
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
        {leading}
        {large ? (
          // A name keeps its words whole: its number goes under it when both do not fit on a line.
          <View
            testID="shelf-texts"
            style={[styles.texts, { columnGap: theme.spacing.sm, rowGap: theme.spacing.xs }]}
          >
            {texts}
          </View>
        ) : (
          texts
        )}
        {unfolds ? <FoldArrow expanded={expanded} reducedMotion={reducedMotion} /> : null}
        {unfolds || large ? null : (
          // The room of an arrow: the numbers stay under each other.
          <View testID="arrow-room" style={{ width: theme.textSizes.caption * fontScale }} />
        )}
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
  texts: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  underName: {
    alignItems: 'flex-start',
    flexBasis: '100%',
  },
});
