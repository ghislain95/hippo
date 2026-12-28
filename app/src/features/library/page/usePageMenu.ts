import { useIsFocused, useNavigation } from 'expo-router';
import { useEffect, useEffectEvent, useMemo, useRef } from 'react';

import { findInTree } from '@/features/classification/categoryChanges';
import { onMerged } from '@/features/classification/mergeEvents';
import { categoryActions } from '@/features/classification/menus';
import { menuTitle } from '@/features/classification/tree/labels';
import { useClassificationActions } from '@/features/classification/useClassificationActions';
import type { CategoryNode } from '@/features/offline/categoryTree';
import type { MenuAction } from '@/ui/ContextMenu';

import type { ListScope } from '../scope';
import { useShelves } from '../shelves/useShelves';

const NO_TREE: CategoryNode[] = [];

/** The gestures of the page, and why the AI proposed its category. */
export type PageMenu = { title?: string; actions: MenuAction[] };

/**
 * « Gérer la catégorie » (category-card design D9): the gestures of the long press of its row, from the same
 * function, null once the copy does not hold the category. The page closes when its category is deleted or
 * merged from there. The same object until what it says changes, and read with the shelves, already there
 * when the page opens: the native bar is written once (living-library design D7).
 */
export function usePageMenu(scope: ListScope) {
  const tree = useShelves().value?.categories ?? NO_TREE;
  const category = useMemo(
    () => (scope.kind === 'category' ? findInTree(tree, scope.id)?.category : undefined),
    [scope, tree],
  );
  const navigation = useNavigation();
  const gestures = useClassificationActions();
  const { pending } = gestures;
  /** The page is there: nobody has left it. */
  const there = useRef(true);
  /** Its merge was asked from here, and is neither done nor given up. */
  const merges = useRef(false);
  const close = () => {
    if (there.current) {
      navigation.goBack();
    }
  };

  const latest = useRef<(key: string) => void>(() => undefined);
  useEffect(() => {
    latest.current = (key) => {
      if (category !== undefined) {
        // Only what was done from here closes the page.
        merges.current = key === 'merge';
        gestures
          .categoryActions(category, tree, close)
          .find((action) => action.key === key)
          ?.run();
      }
    };
  });
  const merged = useEffectEvent((id: string) => {
    if (merges.current && id === String(category?.id)) {
      merges.current = false;
      close();
    }
  });
  useEffect(() => onMerged(({ kind, id }) => (kind === 'category' ? merged(id) : undefined)), []);
  const isFocused = useIsFocused();
  useEffect(() => {
    // Back on the page, its sheet is gone: a merge not told by then was given up, unless it waits for its
    // answer.
    if (isFocused && !pending) {
      merges.current = false;
    }
  }, [isFocused, pending]);
  useEffect(() => {
    there.current = true;
    return () => {
      there.current = false;
    };
  }, []);

  const menu = useMemo<PageMenu | null>(
    () =>
      category === undefined
        ? null
        : {
            title: menuTitle(category, 'Proposée'),
            actions: categoryActions(category, tree, pending).map((action) => ({
              ...action,
              onPress: () => latest.current(action.key),
            })),
          },
    [category, tree, pending],
  );
  return { menu, pending };
}
