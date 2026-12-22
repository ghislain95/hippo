import { Fragment } from 'react';
import { StyleSheet } from 'react-native';

import type { components } from '@/api/schema.gen';
import { oneLine, placeLabel } from '@/features/classification/names';
import type { CategoryRowOfTree } from '@/features/offline/categoryTree';
import { CategoryIcon } from '@/ui/CategoryIcon';
import type { MenuAction } from '@/ui/ContextMenu';
import { Icon } from '@/ui/Icon';
import { itemCount } from '@/ui/itemCount';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { menuTitle, rowLabel } from './labels';
import { categoryProposal } from './proposals';
import { ShelfRow } from './ShelfRow';

type Category = components['schemas']['Category'];

/** A category shown, and whether it is unfolded. */
export type ShownCategory = CategoryRowOfTree & { unfolded: boolean };

type Props = {
  /** The categories to show, in the order of the tree. */
  rows: ShownCategory[];
  reducedMotion: boolean;
  actionsOf: (category: Category) => MenuAction[];
  /** A touch on one that has subcategories. */
  onToggle: (category: Category) => void;
  onOpen: (category: Category) => void;
  onNew: () => void;
};

/**
 * The categories of the copy in the order of the user (RG-132): the roots and, under each one
 * unfolded, « Tout Dev » then those directly under it; last, « Nouvelle catégorie » (RG-131,
 * library-shelves design D8).
 */
export function CategoryTree({ rows, reducedMotion, actionsOf, onToggle, onOpen, onNew }: Props) {
  const theme = useTheme();
  return (
    <>
      {rows.map(({ category, parents, depth, unfolded }, index) => {
        const name = oneLine(category.name);
        const unfolds = category.subcategories.length > 0;
        const proposal = categoryProposal(category, unfolded);
        return (
          <Fragment key={category.id}>
            <ShelfRow
              testID="category"
              name={name}
              count={category.item_count}
              label={rowLabel([
                name,
                placeLabel(parents),
                proposal?.toLowerCase(),
                itemCount(category.item_count),
              ])}
              badge={proposal}
              menuTitle={menuTitle(category, 'Proposée')}
              depth={depth}
              first={index === 0}
              leading={
                <CategoryIcon
                  icon={category.display_icon}
                  colour={category.display_color}
                  depth={depth}
                />
              }
              expanded={unfolds ? unfolded : undefined}
              reducedMotion={reducedMotion}
              actions={actionsOf(category)}
              onPress={() => (unfolds ? onToggle(category) : onOpen(category))}
            />
            {unfolded ? (
              <ShelfRow
                testID="whole-category"
                name={`Tout ${name}`}
                count={category.item_count}
                label={rowLabel([`Tout ${name}`, itemCount(category.item_count)])}
                depth={depth + 1}
                leading={<Icon name="tray.full" size="callout" color="accent" />}
                accent
                onPress={() => onOpen(category)}
              />
            ) : null}
          </Fragment>
        );
      })}
      <Pressable
        accessibilityRole="button"
        onPress={onNew}
        style={({ pressed }) => [
          styles.add,
          {
            gap: theme.spacing.md,
            minHeight: theme.sizes.shelf,
            paddingVertical: theme.spacing.sm,
            paddingHorizontal: theme.spacing.lg,
            borderTopWidth: rows.length === 0 ? 0 : StyleSheet.hairlineWidth,
            borderTopColor: theme.colors.border,
            backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
          },
        ]}
      >
        <Icon name="plus" size="body" color="accent" />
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
