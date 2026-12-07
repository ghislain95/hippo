import { Pressable, StyleSheet } from 'react-native';

import type { components } from '@/api/schema.gen';
import { oneLine } from '@/features/classification/names';
import type { CategoryNode } from '@/features/offline/queries';
import { CategoryDot } from '@/ui/CategoryDot';
import type { MenuAction } from '@/ui/ContextMenu';
import { itemCount } from '@/ui/itemCount';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { ExploreRow } from './ExploreRow';
import { menuTitle, rowLabel } from './labels';

type Category = components['schemas']['Category'];

type Props = {
  categories: CategoryNode[];
  actionsOf: (category: Category) => MenuAction[];
  onOpen: (category: Category) => void;
  onNew: () => void;
};

/**
 * The category tree of the copy: roots by name, each followed by its subcategories by name, then
 * « Nouvelle catégorie » (explore design D2).
 */
export function CategoryTree({ categories, actionsOf, onOpen, onNew }: Props) {
  const theme = useTheme();
  const row = (category: Category, root: Category | null, first: boolean) => (
    <ExploreRow
      key={category.id}
      name={oneLine(category.name)}
      count={category.item_count}
      label={rowLabel([
        oneLine(category.name),
        root === null ? null : `dans ${oneLine(root.name)}`,
        category.status === 'proposed' ? 'proposée' : null,
        itemCount(category.item_count),
      ])}
      badge={category.status === 'proposed' ? 'Proposée' : undefined}
      menuTitle={menuTitle(category, 'Proposée')}
      nested={root !== null}
      first={first}
      leading={<CategoryDot colour={category.display_color} />}
      actions={actionsOf(category)}
      onPress={() => onOpen(category)}
    />
  );

  return (
    <>
      {categories.flatMap((root, index) => [
        row(root, null, index === 0),
        ...root.subcategories.map((sub) => row(sub, root, false)),
      ])}
      <Pressable
        accessibilityRole="button"
        onPress={onNew}
        style={({ pressed }) => [
          styles.add,
          {
            gap: theme.spacing.md,
            minHeight: theme.sizes.target,
            paddingVertical: theme.spacing.md,
            paddingHorizontal: theme.spacing.lg,
            borderTopWidth: categories.length === 0 ? 0 : StyleSheet.hairlineWidth,
            borderTopColor: theme.colors.border,
            backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
          },
        ]}
      >
        <Icon name="plus.circle" size="body" color="accent" />
        <ThemedText color="accent">Nouvelle catégorie</ThemedText>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  add: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
