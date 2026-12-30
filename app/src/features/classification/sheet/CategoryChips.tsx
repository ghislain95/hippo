import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { CategoryNode } from '@/features/offline/categoryTree';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { categoryFill } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { Arrival } from '@/ui/motion/Arrival';
import { Turned } from '@/ui/motion/Turned';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { usePillRadius } from '@/ui/usePillRadius';

import { filingTexts, othersCounted, takeOutLabel } from '../filingTexts';
import { oneLine } from '../names';
import { useArrivals } from '../useArrivals';

/** How many of the others have a chip; the rest is counted, and taken out on its row. */
const SHOWN_OTHERS = 3;

type Props = {
  /** The categories of the draft, the main one first. */
  categories: readonly CategoryNode[];
  onTakeOut: (id: number) => void;
  /** Muted, and takes nothing out. */
  disabled: boolean;
};

/**
 * Where the item will be, always in sight over the tree (category-card design D8): the main category
 * filled with its colour, then the others. Its cross alone takes one out: the rest of a chip says, and
 * does nothing. One that comes grows into the line; a new line is there at once: the list under the head
 * goes with its height (`useShownRow`).
 */
export function CategoryChips({ categories, onTakeOut, disabled }: Props) {
  const theme = useTheme();
  const borderRadius = usePillRadius();
  const { fontScale } = useWindowDimensions();
  const arrivals = useArrivals();
  const { spacing } = theme;
  const { chip, target } = theme.sizes;
  // What the cross takes in the chip; the rest of its target goes over the name, which is no button, and
  // out of the chip, above and below.
  const crossRoom = spacing.xs + theme.textSizes.caption * fontScale + spacing.sm;
  const crossWidth = Math.max(target, crossRoom);
  const counted = categories.length - 1 - SHOWN_OTHERS;
  if (categories.length === 0) {
    return (
      <ThemedText size="callout" style={{ marginHorizontal: theme.spacing.lg }}>
        {filingTexts.unsorted}
      </ThemedText>
    );
  }
  return (
    <View
      testID="filing-chips"
      style={[
        styles.chips,
        // A line every `target`: the crosses of two lines never meet.
        { columnGap: spacing.xs + spacing.xxs, rowGap: target - chip },
      ]}
    >
      {categories.slice(0, 1 + SHOWN_OTHERS).map((category, index) => {
        const main = index === 0;
        const { fill, on } = categoryFill(category.display_color);
        const colour = main ? on : theme.colors[disabled ? 'textMuted' : 'text'];
        const name = oneLine(category.name);
        return (
          <Arrival key={category.id} {...arrivals} style={styles.whole}>
            {/* Its colour, as it becomes the main one or no longer is. */}
            <Turned face={main} solid>
              <View
                testID="filing-chip"
                style={[
                  styles.chip,
                  {
                    minHeight: chip,
                    gap: spacing.xs,
                    paddingLeft: spacing.sm + spacing.xxs,
                    borderRadius,
                    backgroundColor: main ? fill : theme.colors.surface,
                  },
                ]}
              >
                <CategoryIcon
                  icon={category.display_icon}
                  colour={category.display_color}
                  on={main ? on : undefined}
                />
                <View style={[styles.texts, { columnGap: spacing.xs }]}>
                  <ThemedText
                    size="callout"
                    weight="semibold"
                    style={[styles.name, { color: colour, paddingVertical: spacing.xs }]}
                  >
                    {name}
                  </ThemedText>
                  {main ? (
                    <ThemedText size="caption" style={{ color: colour }}>
                      {filingTexts.mainChip}
                    </ThemedText>
                  ) : null}
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={takeOutLabel(name)}
                  accessibilityState={{ disabled }}
                  disabled={disabled}
                  onPress={() => onTakeOut(category.id)}
                  style={({ pressed }) => [
                    styles.cross,
                    {
                      width: crossWidth,
                      height: target,
                      marginVertical: (chip - target) / 2,
                      marginLeft: crossRoom - crossWidth - spacing.xs,
                      paddingRight: spacing.sm,
                      opacity: pressed ? 0.5 : 1,
                    },
                  ]}
                >
                  <Icon name="xmark" size="caption" tintColor={colour} />
                </Pressable>
              </View>
            </Turned>
          </Arrival>
        );
      })}
      {counted > 0 ? (
        <ThemedText size="callout" color="textMuted">
          {othersCounted(counted)}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  whole: {
    maxWidth: '100%',
  },
  // A long name goes on another line, « principale » under it.
  texts: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
    flexWrap: 'wrap',
  },
  name: {
    flexShrink: 1,
  },
  cross: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
