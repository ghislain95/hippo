import { memo, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewInstance } from 'react-native';

import { Icon } from '@/ui/Icon';
import { useIndentation } from '@/ui/indentation';
import { Arrival } from '@/ui/motion/Arrival';
import { useTheme } from '@/ui/theme/useTheme';

import { pathAbove, placeLabel } from '../names';
import { categoryRowOf } from '../tree/CategoryTree';
import { rowLabel } from '../tree/labels';
import { RowContent } from '../tree/RowContent';
import type { ShownCategory } from '../tree/shownRows';
import { useArrivals } from '../useArrivals';
import { cardTexts } from './cardTexts';

/** A place touched, and its row, to see where the category lands under it. */
export type OnChoose = (parentId: number | null, row: ViewInstance | null) => void;

type RowProps = {
  chosen: boolean;
  /** Muted, and chooses nothing: the card is being sent. */
  disabled: boolean;
  onChoose: OnChoose;
};

type PlaceRowProps = RowProps & {
  place: ShownCategory;
  /** Out of its tree, it says where it is. */
  found: boolean;
};

/**
 * A category it can go under (category-card design D3). Memoised, and told nothing of the name typed: a
 * long tree is not drawn again at each letter.
 */
export const PlaceRow = memo(function PlaceRow({ place, found, ...row }: PlaceRowProps) {
  const { category, parents, depth } = place;
  const content = categoryRowOf(place);
  return (
    <Choice
      {...row}
      parentId={category.id}
      depth={found ? 0 : depth}
      label={rowLabel([content.name, placeLabel(parents), content.badge?.toLowerCase()])}
    >
      <RowContent
        {...content}
        color={row.disabled ? 'textMuted' : 'text'}
        count={null}
        arrow={false}
        path={found ? pathAbove(parents) : null}
        wraps
      />
    </Choice>
  );
});

/** « Premier niveau »: under no other. */
export const FirstLevelRow = memo(function FirstLevelRow(row: RowProps) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Choice {...row} parentId={null} depth={0} label={cardTexts.firstLevel}>
      <RowContent
        name={cardTexts.firstLevel}
        color={row.disabled ? 'textMuted' : 'text'}
        count={null}
        arrow={false}
        leading={
          <View
            style={{
              padding: spacing.xs,
              borderRadius: radius.tile,
              backgroundColor: colors.soft,
            }}
          >
            <Icon name="books.vertical" size="body" color="text" />
          </View>
        }
        wraps
      />
    </Choice>
  );
});

type ChoiceProps = RowProps & {
  parentId: number | null;
  depth: number;
  label: string;
  children: ReactNode;
};

function Choice({ parentId, depth, label, chosen, disabled, onChoose, children }: ChoiceProps) {
  const { colors, sizes, spacing } = useTheme();
  const paddingLeft = useIndentation(depth);
  const row = useRef<ViewInstance>(null);
  const arrivals = useArrivals();
  return (
    <Pressable
      ref={row}
      testID="card-place"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: chosen, disabled }}
      disabled={disabled}
      onPress={() => onChoose(parentId, row.current)}
      style={({ pressed }) => [
        styles.row,
        {
          gap: spacing.md,
          minHeight: depth === 0 ? sizes.shelf : sizes.subshelf,
          paddingVertical: spacing.sm,
          paddingRight: spacing.lg,
          paddingLeft,
          backgroundColor: pressed ? colors.border : colors.surface,
        },
      ]}
    >
      {children}
      {chosen ? (
        <Arrival {...arrivals}>
          <Icon name="checkmark" size="body" color="accent" />
        </Arrival>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
