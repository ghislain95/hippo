import { useSyncExternalStore } from 'react';

/**
 * A value that changes while the fiche is scrolled, kept outside the state of the screen: only what
 * reads it with `useLive` is drawn again, and only when it changes (fiche-redesign design D7).
 */
export type Live<T> = {
  get: () => T;
  set: (value: T) => void;
  subscribe: (listener: () => void) => () => void;
};

export function createLive<T>(initial: T): Live<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      if (Object.is(next, value)) {
        return;
      }
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function useLive<T>(live: Live<T>): T {
  return useSyncExternalStore(live.subscribe, live.get);
}

/** What `select` reads of it: what is drawn stays as it is while that does not change, whatever else does. */
export function useLiveOf<T, V extends string | number | boolean | null>(
  live: Live<T>,
  select: (value: T) => V,
): V {
  return useSyncExternalStore(live.subscribe, () => select(live.get()));
}
