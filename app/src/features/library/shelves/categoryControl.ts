import type { RefObject } from 'react';
import type { ViewInstance } from 'react-native';

import type { CategoryRowProps } from '@/features/classification/tree/CategoryTree';
import { menuTitle, rowLabel } from '@/features/classification/tree/labels';
import type { CategoryNode } from '@/features/offline/categoryTree';
import type { MenuAction } from '@/ui/ContextMenu';
import { itemCount } from '@/ui/itemCount';
import type { Opening } from '@/ui/zoom';

/** What the shelves do with a category. */
export type CategoryGestures = {
  /** Opens its page. */
  open: (category: CategoryNode) => void;
  /** The same page, for the tile it grows from. */
  openingOf: (category: CategoryNode) => Opening;
  /** Unfolds it in place, or folds it. */
  toggle: (category: CategoryNode) => void;
  /** Its long press. */
  actionsOf: (category: CategoryNode) => MenuAction[];
  /** Where its tile or its row is told, for one just created. */
  refOf: (category: CategoryNode) => RefObject<ViewInstance | null> | undefined;
};

/**
 * The control a category of the shelves is, the same on its tile as in its row: what VoiceOver reads,
 * its menu, and a touch, which unfolds it or opens its page (RG-131).
 */
export function categoryControl(
  row: CategoryRowProps,
  category: CategoryNode,
  place: string | null,
  { open, toggle, actionsOf, refOf }: CategoryGestures,
) {
  return {
    ref: refOf(category),
    testID: 'category',
    label: rowLabel([row.name, place, row.badge?.toLowerCase(), itemCount(row.count)]),
    menuTitle: menuTitle(category, 'Proposée'),
    actions: actionsOf(category),
    onPress: () => (row.expanded === undefined ? open(category) : toggle(category)),
  };
}
