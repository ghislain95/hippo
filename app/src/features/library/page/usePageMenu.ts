import { useIsFocused, useNavigation } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { components } from '@/api/schema.gen';
import { findInTree } from '@/features/classification/categoryChanges';
import { onMerged, type MergeEvent } from '@/features/classification/mergeEvents';
import { menuTitle } from '@/features/classification/tree/labels';
import {
  useClassificationActions,
  type RowAction,
} from '@/features/classification/useClassificationActions';
import type { CategoryNode } from '@/features/offline/categoryTree';
import type { MenuAction } from '@/ui/ContextMenu';

import type { ListScope } from '../scope';
import { useShelves, type Shelves } from '../shelves/useShelves';

/** The gestures of what a list names, and why the AI proposed it. */
export type PageMenu = {
  /** « Gérer la catégorie », read by VoiceOver: the bar draws « ⋯ ». */
  label: string;
  title?: string;
  actions: MenuAction[];
};

/** What a list names, as the copy holds it now, among those its gestures need. */
type Named =
  | { kind: 'category'; row: CategoryNode; all: CategoryNode[] }
  | { kind: 'type'; row: components['schemas']['ContentType']; all: Shelves['types'] }
  | { kind: 'tag'; row: components['schemas']['Tag']; all: Shelves['tags'] };

function namedBy(scope: ListScope, shelves: Shelves | undefined): Named | null {
  if (shelves === undefined) {
    return null;
  }
  switch (scope.kind) {
    case 'category': {
      const row = findInTree(shelves.categories, scope.id)?.category;
      return row === undefined ? null : { kind: 'category', row, all: shelves.categories };
    }
    case 'type': {
      const row = shelves.types.find(({ key }) => key === scope.id);
      return row === undefined ? null : { kind: 'type', row, all: shelves.types };
    }
    case 'tag': {
      const row = shelves.tags.find(({ id }) => id === scope.id);
      return row === undefined ? null : { kind: 'tag', row, all: shelves.tags };
    }
    default:
      return null;
  }
}

const LABELS = {
  category: 'Gérer la catégorie',
  type: 'Gérer le type',
  tag: 'Gérer le tag',
} as const;

/** The reason of the AI, on a proposal. */
function reasonOf(named: Named): string | undefined {
  switch (named.kind) {
    case 'category':
      return menuTitle(named.row, 'Proposée');
    case 'type':
      return menuTitle(named.row, 'Proposé');
    case 'tag':
      return undefined;
  }
}

/** Those of the long press of its row: a gesture added there is here too. */
function actionsOf(
  named: Named,
  gestures: ReturnType<typeof useClassificationActions>,
  onDeleted?: () => void,
): RowAction[] {
  switch (named.kind) {
    case 'category':
      return gestures.categoryActions(named.row, named.all, onDeleted);
    case 'type':
      return gestures.typeActions(named.row, named.all, onDeleted);
    case 'tag':
      return gestures.tagActions(named.row, named.all);
  }
}

/** Whether two menus are the same to the eye and to VoiceOver: a key has one title and one icon. */
function saysTheSame(a: PageMenu | null, b: PageMenu | null): boolean {
  const said = (menu: PageMenu | null) =>
    menu && [menu.label, menu.title, menu.actions.map(({ key, disabled }) => [key, disabled])];
  return JSON.stringify(said(a)) === JSON.stringify(said(b));
}

/**
 * The menu « ⋯ » of the page of a category and of the list of a type or a tag (signs-and-gestures design
 * D8): the gestures of the long press of its row, from the same functions, null on any other list and
 * once the copy no longer holds what this one names. The list closes when that is deleted or merged from
 * there. The same object until what it says changes, and read with the shelves, already there when the
 * list opens: the native bar is written once (living-library design D7). `name`: the one the copy gives
 * it now, then the last it gave; null before any.
 */
export function usePageMenu(scope: ListScope): {
  menu: PageMenu | null;
  name: string | null;
  /** A write of the management waits, on a list that has gestures. */
  pending: boolean;
} {
  const shelves = useShelves().value;
  const named = namedBy(scope, shelves);
  const navigation = useNavigation();
  const gestures = useClassificationActions();
  const { pending } = gestures;
  /** The list is there: nobody has left it. */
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
      if (named !== null) {
        // Only what was done from here closes the list.
        merges.current = key === 'merge';
        actionsOf(named, gestures, close)
          .find((action) => action.key === key)
          ?.run();
      }
    };
  });
  const merged = useEffectEvent(({ kind, id }: MergeEvent) => {
    if (merges.current && kind === scope.kind && id === String(scope.id)) {
      merges.current = false;
      close();
    }
  });
  useEffect(() => onMerged((event) => merged(event)), []);
  const isFocused = useIsFocused();
  useEffect(() => {
    // Back on the list, its sheet is gone: a merge not told by then was given up, unless it waits for its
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

  const now: PageMenu | null = named && {
    label: LABELS[named.kind],
    title: reasonOf(named),
    actions: actionsOf(named, gestures).map(({ run: _latest, ...entry }) => ({
      ...entry,
      onPress: () => latest.current(entry.key),
    })),
  };
  const [menu, setMenu] = useState(now);
  if (!saysTheSame(menu, now)) {
    setMenu(now);
  }

  // By list: the screen may first be drawn with what was left of another one.
  const [last, setLast] = useState<{ of: ListScope; name: string } | null>(null);
  const name = named?.row.name;
  if (name !== undefined && (name !== last?.name || last.of !== scope)) {
    setLast({ of: scope, name });
  }

  return {
    menu,
    name: last?.of === scope ? last.name : null,
    pending: pending && ['category', 'type', 'tag'].includes(scope.kind),
  };
}
