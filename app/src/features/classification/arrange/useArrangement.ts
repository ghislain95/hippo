import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import type { components } from '@/api/schema.gen';
import { findInTree, takenNameMessage } from '@/features/classification/categoryChanges';
import { tell } from '@/features/classification/dialogs';
import { oneLine } from '@/features/classification/names';
import { categoryTree, type CategoryNode } from '@/features/offline/categoryTree';
import { listCategoryRows, type CategoryRows } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';

import {
  arrangementOf,
  drafted,
  droppedMoves,
  EMPTY_DRAFT,
  nameTaken,
  placed,
  type Draft,
  type Place,
} from './draft';
import { TAKEN_OUT } from './outcomes';
import { changeAnnouncement } from './rows';

const NO_TREE: CategoryNode[] = [];
const NO_ROWS: CategoryRows = { rows: [], filed: { single: new Map(), several: [] } };

const treeOf = ({ rows, filed }: CategoryRows, draft: Draft) =>
  categoryTree(drafted(rows, draft), filed);

/**
 * What « Organiser » arranges (category-order design D8): the copy, followed as it changes, and the
 * draft laid over it. Nothing is written here; nothing is said either while the answer to
 * « Terminé » is awaited (`sending`).
 */
export function useArrangement(opened: readonly number[], sending: boolean) {
  const copy = useCopyQuery(['arrange'], listCategoryRows);
  // A fresh read first, then each answer is followed: as in `MergeTargetSheet`.
  const [readFresh, setReadFresh] = useState(false);
  if (!readFresh && copy.settled) {
    setReadFresh(true);
  }
  const value = readFresh || copy.settled ? copy.value : undefined;
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  /** The copy as it was when a drag started: its rows stay under the finger. */
  const [held, setHeld] = useState<CategoryRows | null>(null);
  const [unfolded, setUnfolded] = useState<ReadonlySet<number>>(() => new Set(opened));

  const shown = held ?? value;
  const tree = useMemo(
    () => (shown === undefined ? NO_TREE : treeOf(shown, draft)),
    [shown, draft],
  );
  const arrangement: components['schemas']['CategoryArrangement'] | null = useMemo(
    () => (value === undefined ? null : arrangementOf(value.rows, draft)),
    [value, draft],
  );

  /** The copy on which the moves were last checked, and those that did not hold on it. */
  const checked = useRef<{ on: CategoryRows | null; dropped: readonly number[] }>({
    on: null,
    dropped: [],
  });
  const refusalSaid = useRef(false);
  /**
   * Says once that a change of the copy took some moves out (RG-132); whether it did. A refusal
   * just said already told what the sync after it brings.
   */
  const sayDropped = useCallback((now: CategoryRows, over: Draft): boolean => {
    if (checked.current.on === now) {
      return false;
    }
    const before = checked.current.dropped;
    const dropped = droppedMoves(now.rows, over);
    checked.current = { on: now, dropped };
    const known = refusalSaid.current;
    refusalSaid.current = false;
    if (known || dropped.every((id) => before.includes(id))) {
      return false;
    }
    tell(TAKEN_OUT);
    return true;
  }, []);
  useEffect(() => {
    if (shown !== undefined && !sending) {
      sayDropped(shown, draft);
    }
  }, [draft, sayDropped, sending, shown]);

  const unfold = useCallback((ids: readonly number[]) => {
    setUnfolded((current) => new Set([...current, ...ids]));
  }, []);

  const toggle = useCallback((id: number) => {
    setUnfolded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }, []);

  /**
   * Puts a category at a place, on the copy as it now is, unfolds where it went and says it; false
   * when its name is taken there, which is said too, like a place that is gone.
   */
  const change = useCallback(
    (id: number, place: Place): boolean => {
      const now = value ?? NO_ROWS;
      // Here too: the change below forgets the moves that do not hold.
      const alreadySaid = sayDropped(now, draft);
      const before = treeOf(now, draft);
      if (nameTaken(now.rows, draft, id, place.parentId)) {
        const name = findInTree(before, id)?.category.name ?? '';
        const parent = place.parentId === null ? null : findInTree(before, place.parentId);
        tell({
          title: takenNameMessage(
            oneLine(name),
            parent === null ? null : oneLine(parent.category.name),
          ),
        });
        return false;
      }
      const next = placed(now.rows, draft, id, place);
      if (next === null) {
        // Only a copy that changed during the drag leaves no such place.
        if (!alreadySaid) {
          tell(TAKEN_OUT);
        }
        return true;
      }
      const after = treeOf(now, next);
      setDraft(next);
      if (next !== draft) {
        // The new draft forgot them: lost again, they are said again.
        checked.current = { on: now, dropped: [] };
      }
      unfold(findInTree(after, id)?.parents.map((parent) => parent.id) ?? []);
      const said = changeAnnouncement(before, after, id);
      if (said !== null) {
        AccessibilityInfo.announceForAccessibility(said);
      }
      return true;
    },
    [draft, sayDropped, unfold, value],
  );

  return {
    unavailable: copy.unavailable,
    tree,
    unfolded,
    draft,
    /** What « Terminé » sends; null when nothing changed. */
    arrangement,
    change,
    toggle,
    unfold,
    /** A refusal said that the categories changed: what the next copy takes out is known. */
    refused: () => {
      refusalSaid.current = true;
    },
    /** Keeps the rows as they are during a drag, then follows the copy again. */
    hold: () => setHeld(value ?? null),
    letGo: () => setHeld(null),
  };
}
