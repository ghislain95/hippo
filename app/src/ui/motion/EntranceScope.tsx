import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import type { EntranceName } from './movements';

type Scope = {
  /** How what is under it enters; null once something did, or when nothing does. */
  current: () => EntranceName | null;
  /** How long they all wait first (ms). */
  wait: number;
  close: () => void;
};

const ScopeContext = createContext<Scope | null>(null);

/** Outside React: no drawing follows it, each element reads it once, when it is drawn. */
function createScope(given: EntranceName | null, wait: number): Scope {
  let entrance = given;
  return {
    current: () => entrance,
    wait,
    close: () => {
      entrance = null;
    },
  };
}

/**
 * What enters together (motion-foundation design D4): the first `Entrance`s drawn at once under it
 * play, then never again. It goes around a list, not in it: a row that the list draws again, or that
 * comes later, is shown at once. Without `plays` nothing under it does. `entrance` is how they come, and
 * `wait` how long after (ms), when something brings them. All are read once.
 */
export function EntranceScope({
  plays = true,
  entrance = 'content',
  wait = 0,
  children,
}: {
  plays?: boolean;
  entrance?: EntranceName;
  wait?: number;
  children: ReactNode;
}) {
  const [scope] = useState(() => createScope(plays ? entrance : null, wait));
  return <ScopeContext.Provider value={scope}>{children}</ScopeContext.Provider>;
}

/** How the element being drawn for the first time enters, null for not at all; the same answer after. */
export function useEntranceName(): EntranceName | null {
  const scope = useContext(ScopeContext);
  const [name] = useState(() => scope?.current() ?? null);
  // After all those drawn with it have read it.
  useEffect(() => scope?.close(), [scope]);
  return name;
}

/** How long what enters together waits first (ms). */
export const useEntranceWait = () => useContext(ScopeContext)?.wait ?? 0;
