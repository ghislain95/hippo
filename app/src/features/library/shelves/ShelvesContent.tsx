import { useRouter } from 'expo-router';
import { useMemo } from 'react';

import { CategoryTree } from '@/features/classification/tree/CategoryTree';
import { menuTitle, rowLabel } from '@/features/classification/tree/labels';
import { typesProposal } from '@/features/classification/tree/proposals';
import { ShelfRow } from '@/features/classification/tree/ShelfRow';
import { shownRows } from '@/features/classification/tree/shownRows';
import {
  categoryKey,
  unfoldedCategories,
  type useUnfolded,
} from '@/features/classification/tree/useUnfolded';
import {
  useClassificationActions,
  type RowAction,
} from '@/features/classification/useClassificationActions';
import { WritePending } from '@/features/classification/WritePending';
import { scopeTitle, type ListScope } from '@/features/library/scope';
import { flattenTree } from '@/features/offline/categoryTree';
import { useShoppingList } from '@/features/offline/useShoppingList';
import { shoppingRows } from '@/features/shopping/rows';
import { leftToBuy, listTexts } from '@/features/shopping/texts';
import type { MenuAction } from '@/ui/ContextMenu';
import { CreationRow } from '@/ui/CreationRow';
import { Icon } from '@/ui/Icon';
import { itemCount } from '@/ui/itemCount';
import { ThemedText } from '@/ui/ThemedText';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { CategoriesHeading } from './CategoriesHeading';
import { ShelfSection } from './ShelfSection';
import { Shortcuts } from './Shortcuts';
import { TagList } from './TagList';
import { TypeList } from './TypeList';
import type { Shelves } from './useShelves';

type Props = {
  shelves: Shelves;
  /** What is unfolded: held by the screen, so that a search leaves it as it is. */
  folding: ReturnType<typeof useUnfolded>;
  onOpen: (scope: ListScope) => void;
};

/** « 1 type », « 7 types »: read by VoiceOver, the number alone is drawn. */
function countOf(count: number, what: 'type' | 'tag'): string {
  return `${count} ${count < 2 ? what : `${what}s`}`;
}

/** How many rows of the shopping list are left to buy; null before the server ever gave it. */
function useToBuy(): number | null {
  const list = useShoppingList().value;
  return useMemo(
    () => (list?.received ? shoppingRows(list.lines).filter(({ ticked }) => !ticked).length : null),
    [list],
  );
}

/** A gesture as its row's context menu and accessibility actions take it. */
function menuOf(actions: RowAction[]): MenuAction[] {
  return actions.map(({ run, ...action }) => ({ ...action, onPress: run }));
}

/**
 * The shelves themselves, from the copy only: the shortcuts, the shopping list, the categories, the
 * types and the tags (RG-131). A touch unfolds a row or opens its list; a long press, its management
 * gestures.
 */
export function ShelvesContent({ shelves, folding, onOpen }: Props) {
  const actions = useClassificationActions();
  const reducedMotion = useReducedMotion();
  const router = useRouter();
  const toBuy = useToBuy();
  const { counts, categories, types, tags } = shelves;
  const { unfolded, toggle, foldCategories } = folding;
  const carried = tags.filter((tag) => tag.item_count > 0);

  const rows = shownRows(categories, unfolded);
  const typesUnfolded = unfolded.has('types');
  const tagsUnfolded = unfolded.has('tags');
  const typesBadge = typesProposal(types, typesUnfolded);
  const all = scopeTitle({ kind: 'all' });

  return (
    <>
      <WritePending pending={actions.pending} />
      <Shortcuts counts={counts} onOpen={(kind) => onOpen({ kind })} />
      <ShelfSection>
        <ShelfRow
          name={all}
          count={counts.all}
          label={rowLabel([all, itemCount(counts.all)])}
          leading={<Icon name="books.vertical" size="body" color="accent" />}
          first
          onPress={() => onOpen({ kind: 'all' })}
        />
        <ShelfRow
          name={listTexts.row}
          count={toBuy}
          label={rowLabel([listTexts.row, toBuy === null ? null : leftToBuy(toBuy)])}
          leading={<Icon name="cart" size="body" color="accent" />}
          onPress={() => router.navigate('/shopping')}
        />
      </ShelfSection>
      <ShelfSection
        heading={
          <CategoriesHeading
            foldable={rows.some((row) => row.unfolded)}
            onFold={foldCategories}
            onArrange={
              flattenTree(categories).length < 2
                ? undefined
                : () => actions.arrange(unfoldedCategories(unfolded))
            }
            arrangeDisabled={actions.pending}
          />
        }
      >
        <CategoryTree rows={rows} reducedMotion={reducedMotion}>
          {(row, category, place) => {
            const whole = `Tout ${row.name}`;
            const open = () => onOpen({ kind: 'category', id: category.id, name: category.name });
            return (
              <>
                <ShelfRow
                  {...row}
                  testID="category"
                  label={rowLabel([
                    row.name,
                    place,
                    row.badge?.toLowerCase(),
                    itemCount(row.count),
                  ])}
                  menuTitle={menuTitle(category, 'Proposée')}
                  actions={menuOf(actions.categoryActions(category, categories))}
                  onPress={() =>
                    row.expanded === undefined ? open() : toggle(categoryKey(category.id))
                  }
                />
                {row.expanded ? (
                  <ShelfRow
                    testID="whole-category"
                    name={whole}
                    count={row.count}
                    label={rowLabel([whole, itemCount(row.count)])}
                    depth={row.depth + 1}
                    leading={<Icon name="tray.full" size="callout" color="accent" />}
                    accent
                    onPress={open}
                  />
                ) : null}
              </>
            );
          }}
        </CategoryTree>
        <CreationRow
          label="Nouvelle catégorie"
          first={rows.length === 0}
          onPress={() => actions.newCategory()}
        />
      </ShelfSection>
      {types.length + carried.length === 0 ? null : (
        <ShelfSection>
          {types.length === 0 ? null : (
            <>
              <ShelfRow
                name="Types"
                count={types.length}
                label={rowLabel(['Types', typesBadge, countOf(types.length, 'type')])}
                badge={typesBadge}
                first
                expanded={typesUnfolded}
                reducedMotion={reducedMotion}
                onPress={() => toggle('types')}
              />
              {typesUnfolded ? (
                <TypeList
                  types={types}
                  actionsOf={(type) => menuOf(actions.typeActions(type, types))}
                  onOpen={({ key, name }) => onOpen({ kind: 'type', id: key, name })}
                  onNew={actions.newType}
                />
              ) : null}
            </>
          )}
          {carried.length === 0 ? null : (
            <>
              <ShelfRow
                name="Tags"
                count={carried.length}
                label={rowLabel(['Tags', countOf(carried.length, 'tag')])}
                first={types.length === 0}
                expanded={tagsUnfolded}
                reducedMotion={reducedMotion}
                onPress={() => toggle('tags')}
              />
              {tagsUnfolded ? (
                <TagList
                  tags={carried}
                  actionsOf={(tag) => menuOf(actions.tagActions(tag, tags))}
                  onOpen={({ id, name }) => onOpen({ kind: 'tag', id, name })}
                />
              ) : null}
            </>
          )}
        </ShelfSection>
      )}
      {/* Every row has gestures: the help line comes with the first one. */}
      {categories.length + types.length + carried.length === 0 ? null : (
        <ThemedText size="caption" color="textMuted" style={{ textAlign: 'center' }}>
          Appui long sur une catégorie, un type ou un tag pour le gérer.
        </ThemedText>
      )}
    </>
  );
}
