import { Children, Fragment, isValidElement, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Fold } from './motion/Fold';
import { FoldRows } from './motion/FoldRows';
import { ThemedText } from './ThemedText';
import { useTheme } from './theme/useTheme';

type Props = {
  /** Without one, for a group of gestures. */
  title?: string;
  /** The rows of the group, separated by hairlines; the group is not drawn without any. */
  children?: ReactNode;
  /** A muted note under the group. */
  footnote?: string | null;
};

/**
 * One group of a screen of rows (Réglages, « Ta veille »): a muted caption title over rows on the surface, and an optional note
 * under them (settings design D7). A row that leaves folds, with the hairline above it, and one that comes
 * unfolds; the only row takes the whole group with it.
 */
export function RowGroup({ title, children, footnote = null }: Props) {
  const theme = useTheme();
  const rows = Children.toArray(children);
  const [seen, setSeen] = useState({ count: rows.length, alone: false });
  if (rows.length !== seen.count) {
    setSeen({ count: rows.length, alone: Math.max(rows.length, seen.count) === 1 });
  }
  return (
    <View style={{ gap: theme.spacing.sm }}>
      {title === undefined ? null : (
        <ThemedText
          accessibilityRole="header"
          size="caption"
          color="textMuted"
          style={[styles.title, { paddingHorizontal: theme.spacing.lg }]}
        >
          {title}
        </ThemedText>
      )}
      {/* Several rows that come, or leave, at once are another list: not seen to (`rowsAfter`). */}
      <Fold
        testID="group-fold"
        open={rows.length > 0}
        still={!seen.alone}
        gap={title === undefined && footnote === null ? 0 : theme.spacing.sm}
      >
        <View
          style={[
            styles.group,
            { backgroundColor: theme.colors.surface, borderRadius: theme.radius.control },
          ]}
        >
          <FoldRows>
            {rows.map((row, index) => (
              // Its own key, or the one of its place (`Children.toArray`).
              <Fragment key={isValidElement(row) ? row.key : index}>
                {index === 0 ? null : (
                  <View
                    testID="row-line"
                    style={[
                      styles.separator,
                      { backgroundColor: theme.colors.border, marginLeft: theme.spacing.lg },
                    ]}
                  />
                )}
                {row}
              </Fragment>
            ))}
          </FoldRows>
        </View>
      </Fold>
      <Fold open={footnote !== null} gap={theme.spacing.sm}>
        <ThemedText
          size="caption"
          color="textMuted"
          style={{ paddingHorizontal: theme.spacing.lg }}
        >
          {footnote}
        </ThemedText>
      </Fold>
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    textTransform: 'uppercase',
  },
  group: {
    overflow: 'hidden',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
  },
});
