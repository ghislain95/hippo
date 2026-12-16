import { memo } from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import { Badge } from '@/ui/Badge';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { FoldArrow } from '@/ui/FoldArrow';
import { Icon } from '@/ui/Icon';
import { useIndentation } from '@/ui/indentation';
import { itemCount } from '@/ui/itemCount';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { rankLabel } from './rows';

/** What VoiceOver offers on a row, for who does not drag. */
export type RowGesture = 'raise' | 'lower' | 'move';

type Props = {
  id: number;
  name: string;
  /** Where a subcategory is (`placeLabel`). */
  place: string | null;
  proposed: boolean;
  icon: string;
  colour: string;
  count: number;
  depth: number;
  rank: number;
  siblings: number;
  /** Another place than its own exists. */
  movable: boolean;
  /** Undefined for a category without any below it. */
  expanded: boolean | undefined;
  /** The first row of the surface, without a line above it. */
  first: boolean;
  /** It is dragged, or below the one that is. */
  dimmed: boolean;
  reducedMotion: boolean;
  onToggle: (id: number) => void;
  onGesture: (id: number, gesture: RowGesture) => void;
  onLayout: (id: number, event: LayoutChangeEvent) => void;
};

const GESTURES: { name: RowGesture; label: string }[] = [
  { name: 'raise', label: 'Monter' },
  { name: 'lower', label: 'Descendre' },
  { name: 'move', label: 'Déplacer vers…' },
];

/**
 * A row of « Organiser » (category-order design D12): one element for VoiceOver. Its handle takes no
 * touch itself, the view around the list does (design D9). Memoised on plain values: a drag draws
 * the rows again only when it starts and ends.
 */
export const ArrangeRow = memo(function ArrangeRow({
  id,
  name,
  place,
  proposed,
  icon,
  colour,
  count,
  depth,
  rank,
  siblings,
  movable,
  expanded,
  first,
  dimmed,
  reducedMotion,
  onToggle,
  onGesture,
  onLayout,
}: Props) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const paddingLeft = useIndentation(depth);
  const offered: Record<RowGesture, boolean> = {
    raise: rank > 1,
    lower: rank < siblings,
    move: movable,
  };
  const badge = proposed ? <Badge label="Proposée" color="warning" /> : null;
  // As `ShelfRow`: at the accessibility sizes the name has the whole line, the rest goes under it.
  const texts = (
    <>
      <ThemedText weight={expanded === true ? 'semibold' : 'regular'} style={styles.name}>
        {name}
      </ThemedText>
      {large ? null : badge}
      <ThemedText size="callout" color="textMuted" style={styles.count}>
        {String(count)}
      </ThemedText>
      {large && proposed ? <View style={styles.underName}>{badge}</View> : null}
    </>
  );

  return (
    <View
      testID="arrange-row"
      onLayout={(event) => onLayout(id, event)}
      style={[
        styles.row,
        {
          minHeight: depth === 0 ? theme.sizes.shelf : theme.sizes.subshelf,
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: theme.colors.border,
        },
        dimmed ? styles.dimmed : null,
      ]}
    >
      <Pressable
        testID="arrange-category"
        accessibilityRole={expanded === undefined ? undefined : 'button'}
        accessibilityLabel={[
          name,
          place,
          proposed ? 'proposée' : null,
          itemCount(count),
          rankLabel(rank, siblings),
        ]
          .filter(Boolean)
          .join(', ')}
        accessibilityState={expanded === undefined ? undefined : { expanded }}
        accessibilityActions={GESTURES.filter((gesture) => offered[gesture.name])}
        onAccessibilityAction={({ nativeEvent }) => {
          const chosen = GESTURES.find((gesture) => gesture.name === nativeEvent.actionName);
          if (chosen !== undefined && offered[chosen.name]) {
            onGesture(id, chosen.name);
          }
        }}
        onPress={expanded === undefined ? undefined : () => onToggle(id)}
        style={[
          styles.category,
          {
            gap: large ? theme.spacing.sm : theme.spacing.md,
            paddingLeft,
            paddingVertical: theme.spacing.sm,
          },
        ]}
      >
        <CategoryIcon icon={icon} colour={colour} depth={depth} />
        {large ? (
          <View style={[styles.texts, { columnGap: theme.spacing.sm, rowGap: theme.spacing.xs }]}>
            {texts}
          </View>
        ) : (
          texts
        )}
        {expanded === undefined ? (
          large ? null : (
            // The room of an arrow: the numbers stay under each other.
            <View style={{ width: theme.textSizes.caption * fontScale }} />
          )
        ) : (
          <FoldArrow expanded={expanded} reducedMotion={reducedMotion} />
        )}
      </Pressable>
      <View
        testID="arrange-handle"
        accessibilityElementsHidden
        pointerEvents="none"
        style={[
          styles.handle,
          {
            minWidth: theme.sizes.target,
            minHeight: theme.sizes.target,
            width: theme.sizes.target,
          },
        ]}
      >
        {/* At one size: wider than its column, it would be touched where it does not drag. */}
        <Icon name="line.3.horizontal" size="body" fixed />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  dimmed: {
    opacity: 0.3,
  },
  category: {
    alignItems: 'center',
    flex: 1,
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
  handle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
