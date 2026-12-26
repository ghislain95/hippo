import { StyleSheet, View } from 'react-native';

import { oneLine } from '@/features/classification/names';
import { pathOf } from '@/features/offline/categoryTree';
import { CategoryIcon } from '@/ui/CategoryIcon';
import type { CategoryFill } from '@/ui/colour';
import { itemCount } from '@/ui/itemCount';
import { OdometerText } from '@/ui/motion/OdometerText';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { resultCount } from './resultCount';
import type { ShownList } from './useList';

type Props = {
  list: ShownList;
  /** The copy has been read. */
  read: boolean;
  /** The colour written on the header, which bears it. */
  on: CategoryFill['on'];
};

/** How long the page has to come before its number rolls (ms). */
const ROLL_WAIT = 260;

/**
 * In the header of a category's page, under its title, its icon, the path above it and the number of
 * items listed: « Tech · 12 éléments ». iOS draws no icon in a title (library-shelves design D1).
 */
export function PageSummary({ list, read, on }: Props) {
  const theme = useTheme();
  const { category, count, narrowed } = list;
  if (!read) {
    // Nothing to say yet, and its room: what is below will not move.
    return (
      <View
        testID="page-summary"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.line, styles.unseen]}
      >
        <CategoryIcon icon="folder" colour={on} depth={0} on={on} />
        <ThemedText size="callout"> </ThemedText>
      </View>
    );
  }
  const parents = category?.parents ?? [];
  const above = parents.at(-1);
  const path = above === undefined ? [] : [oneLine(pathOf(above, parents.slice(0, -1)))];
  return (
    <View testID="page-summary" style={[styles.line, { gap: theme.spacing.sm }]}>
      {category === null ? null : (
        <CategoryIcon
          icon={category.category.display_icon}
          colour={category.category.display_color}
          depth={0}
          on={on}
        />
      )}
      <OdometerText
        text={[...path, narrowed ? resultCount(count) : itemCount(count)].join(' · ')}
        number={count}
        wait={ROLL_WAIT}
        write={(text, style) => (
          <ThemedText size="callout" style={[style, { color: on }]}>
            {text}
          </ThemedText>
        )}
        style={styles.text}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  unseen: {
    opacity: 0,
  },
  text: {
    flexShrink: 1,
  },
});
