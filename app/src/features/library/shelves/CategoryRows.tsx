import { oneLine } from '@/features/classification/names';
import { CategoryTree } from '@/features/classification/tree/CategoryTree';
import { rowLabel } from '@/features/classification/tree/labels';
import { ShelfRow } from '@/features/classification/tree/ShelfRow';
import type { ShownCategory } from '@/features/classification/tree/shownRows';
import type { CategoryNode } from '@/features/offline/categoryTree';
import { Icon } from '@/ui/Icon';
import { itemCount } from '@/ui/itemCount';

import { categoryControl, type CategoryGestures } from './categoryControl';

type Props = {
  rows: ShownCategory[];
  gestures: CategoryGestures;
  reducedMotion: boolean;
  /** Whether a row of the same surface is above them: the first one then has its line. */
  under?: boolean;
  /** They then fold and unfold at once (`useUnfolded`). */
  still?: boolean;
};

/**
 * The categories of the shelves in rows, each unfolded one followed by « Tout <nom> »: the whole tree
 * at the accessibility text sizes, what a tile unfolds at the others (library-tiles design D2).
 */
export function CategoryRows({ rows, gestures, reducedMotion, under = false, still }: Props) {
  return (
    <CategoryTree
      rows={rows}
      reducedMotion={reducedMotion}
      still={still}
      whole={(category, depth) => (
        <WholeCategory category={category} depth={depth} onOpen={gestures.open} />
      )}
    >
      {(row, category, place) => (
        <ShelfRow
          {...row}
          {...categoryControl(row, category, place, gestures)}
          first={row.first && !under}
        />
      )}
    </CategoryTree>
  );
}

type WholeProps = {
  category: CategoryNode;
  /** As the categories under it. */
  depth: number;
  /** The first row of its surface. */
  first?: boolean;
  onOpen: (category: CategoryNode) => void;
};

/** « Tout Dev »: the first row of what a category unfolds, which opens it whole (RG-131). */
export function WholeCategory({ category, depth, first = false, onOpen }: WholeProps) {
  const name = `Tout ${oneLine(category.name)}`;
  return (
    <ShelfRow
      testID="whole-category"
      name={name}
      count={category.item_count}
      label={rowLabel([name, itemCount(category.item_count)])}
      depth={depth}
      first={first}
      leading={<Icon name="tray.full" size="callout" color="accent" />}
      accent
      onPress={() => onOpen(category)}
    />
  );
}
