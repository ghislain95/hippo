import { useIsFocused } from 'expo-router';
import { useEffect, useLayoutEffect, useState } from 'react';
import type { ViewInstance } from 'react-native';

import { onFiled } from '@/features/classification/filedEvents';
import type { ItemActionKey } from '@/features/item-actions/itemActions';
import type { LibraryEntry } from '@/features/offline/queries';
import { focusLater } from '@/ui/useFocusWhen';

import type { ListRow } from './useList';

/**
 * VoiceOver's focus in a list whose rows are changed by their menu (signs-and-gestures design D7): on the
 * row that took the place of one that left the list or changed band, on the row « Annuler » brought back,
 * nowhere else. The first change of that item once the list is in front decides, never what the action
 * was: the same one keeps a row in « Tous les éléments » and takes it out of « À lire ». By item id:
 * unlike those of `useLineFocus`, the rows are not all drawn, and have titles between them.
 */
export function useRowFocus(rows: readonly ListRow[], of: unknown) {
  const [focus] = useState(createRowFocus);
  const isFocused = useIsFocused();
  useLayoutEffect(() => focus.shows(rows, isFocused));

  // Another list, or the same one searched: what is missing from it did not leave it.
  useEffect(() => focus.forget(), [focus, of]);
  useEffect(() => {
    // Under the sheet « Corriger », the change waits for it to be closed.
    const target = isFocused ? focus.afterChange(rows) : focus.left();
    return target === null ? undefined : focusLater(target);
  }, [rows, isFocused, focus]);
  // The message of that sheet has its own « Annuler ».
  useEffect(
    () =>
      onFiled((event) => {
        if (event.kind === 'unfiled') {
          focus.undone(event.itemId);
        } else if (event.changed) {
          focus.filed(event.itemId);
        }
      }),
    [focus],
  );

  return focus;
}

type PlacedItem = { id: string; band: string; entry: LibraryEntry };

/** The items of the rows, each with the band it is under. */
function placed(rows: readonly ListRow[]): PlacedItem[] {
  let band = '';
  return rows.flatMap((row) => {
    if (row.band !== null) {
      band = row.band.key;
      return [];
    }
    return [{ id: row.entry.summary.id, band, entry: row.entry }];
  });
}

/** What the focus needs, held outside React: views and a gesture, no drawing depends on them. */
function createRowFocus() {
  const views = new Map<string, ViewInstance>();
  let rows: readonly ListRow[] = [];
  let isShown = false;
  /** Something was over the list since its rows were last looked at. */
  let isLeft = false;
  /** The item just acted on, or that « Annuler » gives back, and the rows as they were then. */
  let acted: { id: string; rows: readonly ListRow[] } | null = null;
  /** `acted` waits for what the sheet « Corriger » does: given up, it leaves nothing to follow. */
  let inSheet = false;
  let returning: { id: string; rows: readonly ListRow[] } | null = null;

  const viewOf = (id: string) => () => views.get(id) ?? null;

  return {
    seen: (id: string, view: ViewInstance) => {
      views.set(id, view);
      return () => {
        // Pinned, an item is already in its new place while its row folds in the old one.
        if (views.get(id) === view) {
          views.delete(id);
        }
      };
    },
    shows: (now: readonly ListRow[], shown: boolean) => {
      rows = now;
      isShown = shown;
    },
    /** An action starts on an item; for a deletion, it is about to leave. « Annoter » takes none out. */
    acts: (id: string, action: ItemActionKey | 'delete') => {
      acted = action === 'annotate' ? null : { id, rows };
      inSheet = action === 'correct';
      returning = null;
    },
    /** The sheet wrote something. */
    filed: (id: string) => {
      if (acted?.id === id) {
        inSheet = false;
      }
    },
    /** It could not be done. */
    failed: (id: string) => {
      if (acted?.id === id) {
        acted = null;
      }
    },
    undone: (id: string) => {
      const unread = acted?.id === id;
      acted = null;
      if (!isShown) {
        return;
      }
      if (unread) {
        // The list was not read again meanwhile: the row is there, and no change will tell it.
        focusLater(viewOf(id));
      } else {
        returning = { id, rows };
      }
    },
    forget: () => {
      acted = null;
      returning = null;
    },
    /** The list is no more in front: nobody waits in it for what « Annuler » gives back. */
    left: (): null => {
      returning = null;
      isLeft = true;
      return null;
    },
    /** The view to focus once the rows changed; null for none. */
    afterChange: (nowRows: readonly ListRow[]): (() => ViewInstance | null) | null => {
      // Back in front without it: the sheet was given up.
      if (isLeft && inSheet) {
        acted = null;
      }
      isLeft = false;
      const was = returning ?? acted;
      if (was === null) {
        return null;
      }
      const before = placed(was.rows);
      const now = placed(nowRows);
      const at = before.findIndex(({ id }) => id === was.id);
      const item = now.find(({ id }) => id === was.id);
      // Not read again yet: the change is another's, or the clock's.
      if (item?.entry === before[at]?.entry) {
        return null;
      }
      if (returning !== null) {
        if (item === undefined) {
          return null;
        }
        returning = null;
        return viewOf(item.id);
      }
      acted = null;
      if (at === -1 || item?.band === before[at]?.band) {
        return null;
      }
      const listed = new Set(now.map(({ id }) => id));
      const next = [...before.slice(at + 1), ...before.slice(0, at).reverse()].find(({ id }) =>
        listed.has(id),
      );
      return next === undefined ? null : viewOf(next.id);
    },
  };
}
