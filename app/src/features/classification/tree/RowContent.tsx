import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Badge } from '@/ui/Badge';
import { FoldArrow } from '@/ui/FoldArrow';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import type { TextColorName } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

/** What a row of a tree that unfolds shows, whatever a touch on it does. */
export type RowContentProps = {
  name: string;
  /** Null when it is not known. */
  count: number | null;
  /** « Proposée », or the proposals a folded row hides. */
  badge?: string;
  /** Before the name: the icon of a category, a symbol. */
  leading?: ReactNode;
  /** Whether it is unfolded; undefined for a row that does not unfold. */
  expanded?: boolean;
  reducedMotion?: boolean;
};

type Props = RowContentProps & {
  color?: TextColorName;
  /** Beside its name, before its badge: « Principale ». */
  mark?: string;
  /** Under its name, where it is: a category out of its tree (« Tech › Dev »). */
  path?: string | null;
  /** False in a row whose arrow is a control of its own, which draws it or keeps its room. */
  arrow?: boolean;
  /**
   * What does not fit beside the name goes under it, as at the accessibility sizes: a row with more
   * than a name and a number, measured by its container at the width of its texts.
   */
  wraps?: boolean;
};

/** The inside of a row of the tree: its icon, its name, its number and its arrow. */
export function RowContent({
  name,
  count,
  badge,
  leading,
  expanded,
  reducedMotion = false,
  color = 'text',
  mark,
  path = null,
  arrow = true,
  wraps = false,
}: Props) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const unfolds = expanded !== undefined;

  const texts = (
    <>
      <ThemedText
        weight={expanded === true ? 'semibold' : 'regular'}
        color={color}
        style={styles.name}
      >
        {name}
      </ThemedText>
      {mark === undefined ? null : <Badge label={mark} color="accent" />}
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
      {path === null ? null : (
        <ThemedText size="caption" color="textMuted" style={styles.path}>
          {path}
        </ThemedText>
      )}
    </>
  );

  return (
    <>
      {leading}
      {large || wraps ? (
        // A name keeps its words whole: its number goes under it when both do not fit on a line.
        <View
          testID="shelf-texts"
          style={[
            styles.texts,
            wraps ? styles.natural : styles.filling,
            { columnGap: theme.spacing.sm, rowGap: theme.spacing.xs },
          ]}
        >
          {texts}
        </View>
      ) : (
        texts
      )}
      {arrow && unfolds ? <FoldArrow expanded={expanded} reducedMotion={reducedMotion} /> : null}
      {!arrow || unfolds || large ? null : (
        // The room of an arrow: the numbers stay under each other.
        <View testID="arrow-room" style={{ width: theme.textSizes.caption * fontScale }} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  name: {
    flexShrink: 1,
  },
  count: {
    marginLeft: 'auto',
  },
  texts: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  filling: {
    flex: 1,
  },
  // Measured at the width of its texts, not at none: what follows the row knows its room.
  natural: {
    flexGrow: 1,
    flexShrink: 1,
  },
  underName: {
    alignItems: 'flex-start',
    flexBasis: '100%',
  },
  path: {
    flexBasis: '100%',
  },
});
