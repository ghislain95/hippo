import { ScrollView, StyleSheet, View } from 'react-native';

import { oneLine } from '@/features/classification/names';
import type { CategoryNode } from '@/features/offline/categoryTree';
import { Chip } from '@/ui/Chip';
import type { CategoryFill } from '@/ui/colour';
import { itemCount } from '@/ui/itemCount';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  category: CategoryNode;
  /** The subcategory listed; null: the whole category. */
  selected: number | null;
  onSelect: (categoryId: number | null) => void;
  /** The header, when it bears the row; without it, the row is on the page. */
  over?: CategoryFill;
};

/**
 * « Tout », then the categories directly under the one of the page: one narrows the list to it
 * (library-shelves design D3). It scrolls sideways; at the accessibility sizes it wraps.
 */
export function SubcategoryRow({ category, selected, onSelect, over }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const chips = [
    <Chip
      key="all"
      testID="subcategory"
      label="Tout"
      accessibilityLabel={`Tout, ${itemCount(category.item_count)}`}
      selected={selected === null}
      over={over}
      onPress={() => onSelect(null)}
    />,
    ...category.subcategories.map((sub) => (
      <Chip
        key={sub.id}
        testID="subcategory"
        label={`${oneLine(sub.name)} ${sub.item_count}`}
        accessibilityLabel={`${oneLine(sub.name)}, ${itemCount(sub.item_count)}`}
        selected={selected === sub.id}
        over={over}
        onPress={() => onSelect(sub.id)}
      />
    )),
  ];
  const space = { gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg };

  return large ? (
    <View testID="subcategories" style={[styles.wrapped, space]}>
      {chips}
    </View>
  ) : (
    <ScrollView
      testID="subcategories"
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={space}
    >
      {chips}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrapped: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
