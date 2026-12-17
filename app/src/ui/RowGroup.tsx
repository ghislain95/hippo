import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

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
 * under them (settings design D7).
 */
export function RowGroup({ title, children, footnote = null }: Props) {
  const theme = useTheme();
  const rows = Children.toArray(children);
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
      {rows.length === 0 ? null : (
        <View
          style={[
            styles.group,
            { backgroundColor: theme.colors.surface, borderRadius: theme.radius.control },
          ]}
        >
          {rows.map((row, index) => (
            // Its own key, or the one of its place (`Children.toArray`).
            <Fragment key={isValidElement(row) ? row.key : index}>
              {index === 0 ? null : (
                <View
                  style={[
                    styles.separator,
                    { backgroundColor: theme.colors.border, marginLeft: theme.spacing.lg },
                  ]}
                />
              )}
              {row}
            </Fragment>
          ))}
        </View>
      )}
      {footnote === null ? null : (
        <ThemedText
          size="caption"
          color="textMuted"
          style={{ paddingHorizontal: theme.spacing.lg }}
        >
          {footnote}
        </ThemedText>
      )}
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
