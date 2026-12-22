import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

type Scope = {
  /** Whether nothing entered yet. */
  isOpen: () => boolean;
  close: () => void;
};

const ScopeContext = createContext<Scope | null>(null);

/** Outside React: no drawing follows it, each element reads it once, when it is drawn. */
function createScope(): Scope {
  let open = true;
  return {
    isOpen: () => open,
    close: () => {
      open = false;
    },
  };
}

/**
 * What enters together (motion-foundation design D4): the first `Entrance`s drawn at once under it
 * play, then never again. It goes around a list, not in it: a row that the list draws again, or that
 * comes later, is shown at once.
 */
export function EntranceScope({ children }: { children: ReactNode }) {
  const [scope] = useState(createScope);
  return <ScopeContext.Provider value={scope}>{children}</ScopeContext.Provider>;
}

/** Whether the element being drawn for the first time plays its entrance; the same answer after. */
export function usePlaysEntrance(): boolean {
  const scope = useContext(ScopeContext);
  const [plays] = useState(() => scope?.isOpen() ?? false);
  // After all those drawn with it have read it.
  useEffect(() => scope?.close(), [scope]);
  return plays;
}
