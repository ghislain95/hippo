import { useCallback, useMemo, useState } from 'react';

import { itemActions, type ItemAction } from '@/features/item-actions/itemActions';
import { useItemRunner } from '@/features/item-actions/useItemRunner';
import type { LibraryEntry } from '@/features/offline/queries';

export type ItemActions = {
  actions: ItemAction[];
  /** Does an action (`useItemRunner`); resolves whether it was done. */
  run: (action: ItemAction) => Promise<boolean>;
  /**
   * Grows each time « Annuler » brings back an action that took the card out: the card's swipe is
   * drawn again at rest, even when Aujourd'hui was not read again meanwhile (reading-gestures design D8).
   */
  round: number;
};

/** The actions of the item of « Reprendre la lecture », bound to it (reading-gestures design D7). */
export function useItemActions({ summary }: LibraryEntry): ItemActions {
  const runItem = useItemRunner();
  const [round, setRound] = useState(0);
  const { id } = summary;
  const actions = useMemo(() => itemActions(summary), [summary]);
  const run = useCallback(
    (action: ItemAction) =>
      runItem(id, action, {
        onUndo: () => {
          if (action.leaves) {
            setRound((was) => was + 1);
          }
        },
      }),
    [id, runItem],
  );
  return useMemo(() => ({ actions, run, round }), [actions, run, round]);
}
