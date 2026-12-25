import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { LightScope } from '@/ui/relief';
import { useNow } from '@/ui/useNow';

import { sunAt } from './moments';

const MinuteContext = createContext<number | null>(null);

/**
 * The one clock of the scene and of its strip, which are not in the same part of the screen: they change
 * together, each minute, and the page between them is not drawn again. Only what the page raises is: the
 * sun of the scene lights it (touch-and-depth design D3).
 */
export function SceneClock({ children }: { children: ReactNode }) {
  const now = useNow('minute');
  const { across, up } = useMemo(() => sunAt(now), [now]);
  // By where it is, not by the minute: at night the moon stays in its place for hours.
  const sun = useMemo(() => ({ across, up }), [across, up]);
  return (
    <MinuteContext.Provider value={now}>
      <LightScope value={sun}>{children}</LightScope>
    </MinuteContext.Provider>
  );
}

/** The time the scene shows, in a `SceneClock`. */
export function useSceneNow(): number {
  const now = useContext(MinuteContext);
  if (now === null) {
    throw new Error('useSceneNow needs a SceneClock above it');
  }
  return now;
}
