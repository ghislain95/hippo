import type { components } from '@/api/schema.gen';
import type { CategoryNode } from '@/features/offline/categoryTree';
import type { IconName } from '@/ui/Icon';

import { canMove } from './categoryChanges';
import {
  categoryMergeTargets,
  hasSubcategories,
  tagMergeTargets,
  typeMergeTargets,
} from './mergeTargets';

type Category = components['schemas']['Category'];
type ContentType = components['schemas']['ContentType'];
type Tag = components['schemas']['Tag'];

export type ActionKey =
  'accept' | 'edit' | 'move' | 'newSubcategory' | 'merge' | 'delete' | 'rename';

export type MenuEntry = {
  key: ActionKey;
  title: string;
  icon: IconName;
  destructive: boolean;
  /** While a write waits, every gesture is disabled (explore design D6). */
  disabled: boolean;
};

const entries: Record<ActionKey, Omit<MenuEntry, 'disabled'>> = {
  accept: { key: 'accept', title: 'Accepter', icon: 'checkmark', destructive: false },
  edit: { key: 'edit', title: 'Modifier…', icon: 'pencil', destructive: false },
  move: { key: 'move', title: 'Déplacer vers…', icon: 'folder', destructive: false },
  newSubcategory: {
    key: 'newSubcategory',
    title: 'Nouvelle sous-catégorie',
    icon: 'plus',
    destructive: false,
  },
  merge: {
    key: 'merge',
    title: 'Fusionner dans…',
    icon: 'arrow.triangle.merge',
    destructive: false,
  },
  delete: { key: 'delete', title: 'Supprimer', icon: 'trash', destructive: true },
  rename: { key: 'rename', title: 'Renommer…', icon: 'pencil', destructive: false },
};

function menu(keys: (ActionKey | false)[], pending: boolean): MenuEntry[] {
  return keys
    .filter((key): key is ActionKey => key !== false)
    .map((key) => ({ ...entries[key], disabled: pending }));
}

/**
 * The gestures of a category row, in order (explore design D5): « Déplacer vers… » when another
 * place than its own exists, « Supprimer » when the copy sees it without item nor subcategory (the
 * server decides in the end).
 */
export function categoryActions(
  category: Category,
  tree: CategoryNode[],
  pending = false,
): MenuEntry[] {
  return menu(
    [
      category.status === 'proposed' && 'accept',
      'edit',
      canMove(category, tree) && 'move',
      'newSubcategory',
      categoryMergeTargets(category, tree).length > 0 && 'merge',
      category.item_count === 0 && !hasSubcategories(category, tree) && 'delete',
    ],
    pending,
  );
}

/**
 * The gestures of a content type (RG-72): one with its own template is only edited; another is
 * merged when another type exists, and deleted when the copy sees it without item (the server, which
 * counts the items of every user, decides in the end).
 */
export function typeActions(type: ContentType, types: ContentType[], pending = false): MenuEntry[] {
  const removable = !type.has_template;
  return menu(
    [
      type.status === 'proposed' && 'accept',
      'edit',
      removable && typeMergeTargets(type, types).length > 0 && 'merge',
      removable && type.item_count === 0 && 'delete',
    ],
    pending,
  );
}

/** The gestures of a tag (RG-74). */
export function tagActions(tag: Tag, tags: Tag[], pending = false): MenuEntry[] {
  return menu(['rename', tagMergeTargets(tag, tags).length > 0 && 'merge'], pending);
}
