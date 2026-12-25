import { createContext, useContext, type ReactNode } from 'react';

import { useNow } from '@/ui/useNow';

const MinuteContext = createContext<number | null>(null);

/**
 * The one clock of the scene and of its strip, which are not in the same part of the screen: they change
 * together, each minute, and the page between them is not drawn again.
 */
export function SceneClock({ children }: { children: ReactNode }) {
  return <MinuteContext.Provider value={useNow('minute')}>{children}</MinuteContext.Provider>;
}

/** The time the scene shows, in a `SceneClock`. */
export function useSceneNow(): number {
  const now = useContext(MinuteContext);
  if (now === null) {
    throw new Error('useSceneNow needs a SceneClock above it');
  }
  return now;
}
