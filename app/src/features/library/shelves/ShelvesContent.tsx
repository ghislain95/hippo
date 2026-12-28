import { useRouter } from 'expo-router';
import { useMemo, useRef } from 'react';
import { useWindowDimensions, type TextInstance, type ViewInstance } from 'react-native';

import { useAwaitedCategories } from '@/features/classification/awaitedCategories';
import { rowLabel } from '@/features/classification/tree/labels';
import { typesProposal } from '@/features/classification/tree/proposals';
import { ShelfRow } from '@/features/classification/tree/ShelfRow';
import { shownRows } from '@/features/classification/tree/shownRows';
import {
  categoryKey,
  unfoldedCategories,
  type useUnfolded,
} from '@/features/classification/tree/useUnfolded';
import type {
  RowAction,
  useClassificationActions,
} from '@/features/classification/useClassificationActions';
import { useListOpening } from '@/features/library/openLibrary';
import { scopeTitle, type ListScope } from '@/features/library/scope';
import { flattenTree, type CategoryNode } from '@/features/offline/categoryTree';
import { useShoppingList } from '@/features/offline/useShoppingList';
import { shoppingRows } from '@/features/shopping/rows';
import { leftToBuy, listTexts } from '@/features/shopping/texts';
import type { MenuAction } from '@/ui/ContextMenu';
import { Icon } from '@/ui/Icon';
import { itemCount } from '@/ui/itemCount';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { CategoriesHeading } from './CategoriesHeading';
import type { CategoryGestures } from './categoryControl';
import { CategoryRows } from './CategoryRows';
import { CategoryTiles } from './CategoryTiles';
import { columnsFor } from './columnsFor';
import { ShelfPart } from './ElasticShelves';
import { FoldAll } from './FoldAll';
import { LandingPlace } from './LandingPlace';
import { ShelfSection } from './ShelfSection';
import { DIVE, Shore } from './Shore';
import { TagList } from './TagList';
import { TypeList } from './TypeList';
import type { useLandingPlace } from './useLandingPlace';
import type { Shelves } from './useShelves';

type Props = {
  shelves: Shelves;
  /** What is unfolded: held by the screen, so that a search leaves it as it is. */
  folding: ReturnType<typeof useUnfolded>;
  actions: ReturnType<typeof useClassificationActions>;
  /** The words of the sea have been in sight: its number has rolled. */
  seaRead: boolean;
  onSeaRead: () => void;
  onOpen: (scope: ListScope) => void;
  /** The category just created, and where it is told. */
  landing: ReturnType<typeof useLandingPlace>;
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

const pageOf = ({ id, name, display_color }: CategoryNode): ListScope => ({
  kind: 'category',
  id,
  name,
  colour: display_color,
});

/** A gesture as its row's context menu and accessibility actions take it. */
function menuOf(actions: RowAction[]): MenuAction[] {
  return actions.map(({ run, ...action }) => ({ ...action, onPress: run }));
}

/**
 * The shelves under the shortcuts, from the copy only: « Plonger », the shopping list, the categories, the
 * types and the tags (RG-131), then the sea. A touch unfolds a tile or a row, or opens its list; a long
 * press, its management gestures. Each block is a `ShelfPart`, which a fast scroll moves with the others.
 */
export function ShelvesContent({
  shelves,
  folding,
  actions,
  seaRead,
  onSeaRead,
  onOpen,
  landing,
}: Props) {
  const reducedMotion = useReducedMotion();
  const router = useRouter();
  const openingOf = useListOpening();
  const toBuy = useToBuy();
  const { width, fontScale } = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const { counts, dives, types, tags } = shelves;
  // One just created is there before the sync brings it, its gestures greyed until then.
  const { tree: categories, awaited } = useAwaitedCategories(shelves.categories);
  const headingPlace = useRef<ViewInstance>(null);
  const headingTitle = useRef<TextInstance>(null);
  const { unfolded, toggle, foldCategories } = folding;
  const carried = tags.filter((tag) => tag.item_count > 0);

  const rows = shownRows(categories, unfolded);
  const typesUnfolded = unfolded.has('types');
  const tagsUnfolded = unfolded.has('tags');
  const typesBadge = typesProposal(types, typesUnfolded);
  const all = scopeTitle({ kind: 'all' });
  const dive = () => router.navigate('/dive');
  const gestures: CategoryGestures = {
    open: (category) => onOpen(pageOf(category)),
    openingOf: (category) => openingOf(pageOf(category)),
    toggle: ({ id }) => toggle(categoryKey(id)),
    actionsOf: (category) => {
      const menu = menuOf(actions.categoryActions(category, categories));
      // The same lines: nothing of its tile is mounted when the sync brings it, and iOS has no way to
      // open no menu (`LinkPreviewNativeView.swift`).
      return awaited.has(category.id) ? menu.map((line) => ({ ...line, disabled: true })) : menu;
    },
    refOf: landing.refOf,
  };

  const heading = (
    <CategoriesHeading
      ref={headingPlace}
      title={headingTitle}
      onNew={() => actions.newCategory()}
      onArrange={
        // Those the copy holds: the others have no place to be given yet.
        flattenTree(shelves.categories).length < 2
          ? undefined
          : () => actions.arrange(unfoldedCategories(unfolded))
      }
      arrangeDisabled={actions.pending}
    />
  );
  // Rows at the accessibility text sizes: a tile would leave its name no room.
  const inTiles = !large;

  return (
    <>
      <ShelfPart>
        <ShelfSection>
          <ShelfRow
            name={all}
            count={counts.all}
            label={rowLabel([all, itemCount(counts.all)])}
            leading={<Icon name="books.vertical" size="body" color="accent" />}
            first
            onPress={() => onOpen({ kind: 'all' })}
          />
          {dives ? (
            <ShelfRow
              name={DIVE}
              count={null}
              label={rowLabel([DIVE, 'du plus récent au plus ancien'])}
              leading={<Icon name="water.waves" size="body" color="accent" />}
              onPress={dive}
            />
          ) : null}
          <ShelfRow
            name={listTexts.row}
            count={toBuy}
            label={rowLabel([listTexts.row, toBuy === null ? null : leftToBuy(toBuy)])}
            leading={<Icon name="cart" size="body" color="accent" />}
            onPress={() => router.navigate('/shopping')}
          />
        </ShelfSection>
      </ShelfPart>
      {rows.length === 0 ? (
        <ShelfPart>{heading}</ShelfPart>
      ) : inTiles ? (
        <CategoryTiles
          heading={heading}
          rows={rows}
          columns={columnsFor(width, fontScale)}
          gestures={gestures}
          reducedMotion={reducedMotion}
        />
      ) : (
        <ShelfPart>
          <ShelfSection heading={heading}>
            <CategoryRows rows={rows} gestures={gestures} reducedMotion={reducedMotion} />
          </ShelfSection>
        </ShelfPart>
      )}
      {rows.some((row) => row.unfolded) ? (
        <ShelfPart>
          <FoldAll heading={headingPlace} title={headingTitle} onFold={foldCategories} />
        </ShelfPart>
      ) : null}
      {types.length + carried.length === 0 ? null : (
        <ShelfPart>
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
        </ShelfPart>
      )}
      {/* Every row has gestures: the help line comes with the first one. */}
      {categories.length + types.length + carried.length === 0 ? null : (
        <ShelfPart>
          <ThemedText size="caption" color="textMuted" style={{ textAlign: 'center' }}>
            Appui long sur une catégorie, un type ou un tag pour le gérer.
          </ThemedText>
        </ShelfPart>
      )}
      {dives ? <Shore count={counts.all} held={!seaRead} onRead={onSeaRead} onDive={dive} /> : null}
      {/* Last: React gives the ref of what is above it first, in the same drawing. */}
      <LandingPlace
        lands={landing.lands}
        place={landing.place}
        seenRef={landing.seen}
        toldRef={landing.told}
      />
    </>
  );
}
