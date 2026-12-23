import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

/**
 * Around the whole app, in the root layout: a gesture of Gesture Handler is followed under it only. A
 * sheet, which iOS draws in a view of its own, needs another one when it has a gesture.
 */
export function GestureRoot({ children }: { children: ReactNode }) {
  return <GestureHandlerRootView>{children}</GestureHandlerRootView>;
}
