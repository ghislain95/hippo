import { createContext, useContext } from 'react';

/**
 * Stops the scroll of the screen while a row holds a horizontal swipe, and lets it go after
 * (edition-redesign design D8): React Native blocks a native scroll only when the responder is an
 * ancestor of the scroll view, which a row inside it is not. `Screen` provides it; elsewhere it
 * does nothing.
 */
export const ScrollLockContext = createContext<(locked: boolean) => void>(() => undefined);

export const useScrollLock = (): ((locked: boolean) => void) => useContext(ScrollLockContext);
