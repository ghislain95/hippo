import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { nextMidnight } from '@/ui/dates';

const MINUTE_MS = 60_000;

/**
 * The time a screen shows dates against, re-read when the local day changes (or each minute with
 * `minute`) and when the app comes back to the foreground (library design D8). The « no timer »
 * rule of ADR-0018 is the sync's.
 */
export function useNow(every: 'day' | 'minute' = 'day'): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const read = () => setNow(Date.now());
    const next = every === 'day' ? nextMidnight(now) : now + MINUTE_MS;
    const timer = setTimeout(read, Math.max(next - Date.now(), 0));
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        read();
      }
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [now, every]);

  return now;
}
