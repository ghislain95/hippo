import { useCallback, useState } from 'react';

import type { Bottle } from '@/features/offline/queries';
import { startOfDay } from '@/ui/dates';

/**
 * The bottle of the day (RG-167, sea-fantasies design D3): what it holds, null without any, whether its card
 * is unfolded, and what a touch of it does. Another item, or another day, is another bottle: it comes closed.
 */
export function useBottle(held: Bottle | null, now: number) {
  const which = held === null ? null : `${startOfDay(now)} ${held.entry.summary.id}`;
  const [state, setState] = useState({ which, open: false });
  if (state.which !== which) {
    // Set while drawing, as React advises: another card is never drawn unfolded.
    setState({ which, open: false });
  }
  const onPress = useCallback(() => setState((now) => ({ ...now, open: !now.open })), []);
  return { held, open: state.open, onPress };
}
