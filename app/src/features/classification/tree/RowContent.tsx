import { useRef, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Badge } from '@/ui/Badge';
import { FoldArrow } from '@/ui/FoldArrow';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import type { TextColorName } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

/** A point of the row, from its top left corner. */
export type Place = { x: number; y: number };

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
  /**
   * The room of a plus laid over the row (`TypesRow`), right after its name, before what a folded row
   * alone says, and where it starts, at half its height. Kept folded too: nothing moves when the plus
   * comes, nor is under it.
   */
  plus?: { room: number; onPlace: (place: Place) => void };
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
   * than a name and a number.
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
  plus,
}: Props) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const unfolds = expanded !== undefined;
  const boxed = large || wraps;
  // iOS places the room in the box of the texts, and tells the two in any order.
  const box = useRef<Place>({ x: 0, y: 0 });
  const room = useRef<Place | null>(null);
  const tellPlace = () => {
    if (room.current !== null) {
      const { x, y } = boxed ? box.current : { x: 0, y: 0 };
      plus?.onPlace({ x: x + room.current.x, y: y + room.current.y });
    }
  };

  const texts = (
    <>
      <ThemedText
        // Beside a plus it keeps its weight: a wider name would move it, or send the number under it.
        weight={expanded === true && plus === undefined ? 'semibold' : 'regular'}
        color={color}
        style={styles.name}
      >
        {name}
      </ThemedText>
      {plus === undefined ? null : (
        <View
          testID="plus-room"
          onLayout={({ nativeEvent }) => {
            room.current = nativeEvent.layout;
            tellPlace();
          }}
          // Without a height: the row stays as high as the others.
          style={{ width: plus.room }}
        />
      )}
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
      {boxed ? (
        // A name keeps its words whole: its number goes under it when both do not fit on a line.
        <View
          testID="shelf-texts"
          onLayout={
            plus === undefined
              ? undefined
              : ({ nativeEvent }) => {
                  box.current = nativeEvent.layout;
                  tellPlace();
                }
          }
          style={[
            styles.texts,
            styles.filling,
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
  underName: {
    alignItems: 'flex-start',
    flexBasis: '100%',
  },
  path: {
    flexBasis: '100%',
  },
});
