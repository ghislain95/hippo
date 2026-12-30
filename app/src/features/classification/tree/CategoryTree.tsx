import { Fragment, type ReactNode } from 'react';

import { oneLine, placeLabel } from '@/features/classification/names';
import type { CategoryNode } from '@/features/offline/categoryTree';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { Fold } from '@/ui/motion/Fold';

import { categoryProposal } from './proposals';
import type { RowContentProps } from './RowContent';
import { branchesOf, type Branch, type ShownCategory } from './shownRows';

/** What the row of a category shows, the same in every tree. */
export type CategoryRowProps = RowContentProps & {
  count: number;
  depth: number;
  first: boolean;
};

type Props = {
  /** The categories to show, in the order of the tree (`shownRows`). */
  rows: ShownCategory[];
  reducedMotion: boolean;
  /**
   * Draws a category: its row and what a touch on it does, `place` being where it is, for VoiceOver.
   */
  children: (row: CategoryRowProps, category: CategoryNode, place: string | null) => ReactNode;
  /** The first row under an unfolded category, `depth` being that of its subcategories: « Tout Dev ». */
  whole?: (category: CategoryNode, depth: number) => ReactNode;
  /** One row under the other, whatever holds what: tiles, or what a field finds. */
  flat?: boolean;
  /** They then fold and unfold at once (`useUnfolded`). */
  still?: boolean;
};

/** What a row says of a category, in every list of the tree: the card of a category draws it too. */
export function categoryRowOf({
  category,
  depth,
  unfolded,
}: Pick<ShownCategory, 'category' | 'depth' | 'unfolded'>): Pick<
  CategoryRowProps,
  'name' | 'badge' | 'leading'
> {
  return {
    name: oneLine(category.name),
    badge: categoryProposal(category, unfolded),
    leading: (
      <CategoryIcon icon={category.display_icon} colour={category.display_color} depth={depth} />
    ),
  };
}

/**
 * The categories of the copy in the order of the user (RG-132), those that have subcategories
 * unfolding in place (RG-131, library-shelves design D8). One tree for the shelves and « Ranger », each
 * with the gestures of its own rows (secondary-categories design D8). What a category unfolds moves as
 * one, those unfolded in it included (fluid-changes design D2).
 */
export function CategoryTree({ rows, flat = false, ...props }: Props) {
  return (
    <Branches
      {...props}
      branches={flat ? rows.map((row) => ({ row, under: null })) : branchesOf(rows)}
      first
    />
  );
}

type BranchesProps = Omit<Props, 'rows' | 'flat'> & {
  branches: Branch[];
  /** The first of them is the first row of the tree. */
  first: boolean;
};

function Branches({ branches, first, ...props }: BranchesProps) {
  const { reducedMotion, children, whole, still } = props;
  return branches.map(({ row: { category, parents, depth, unfolded }, under }, index) => (
    <Fragment key={category.id}>
      {children(
        {
          ...categoryRowOf({ category, depth, unfolded }),
          count: category.item_count,
          expanded: category.subcategories.length > 0 ? unfolded : undefined,
          reducedMotion,
          depth,
          first: first && index === 0,
        },
        category,
        placeLabel(parents),
      )}
      {under === null ? null : (
        <Fold testID="branch" open={unfolded} still={still}>
          {whole?.(category, depth + 1)}
          <Branches {...props} branches={under} first={false} />
        </Fold>
      )}
    </Fragment>
  ));
}
