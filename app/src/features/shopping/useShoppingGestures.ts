import { useCallback } from 'react';
import { Alert } from 'react-native';

import type { ShoppingGesture } from '@/features/offline/shopping';
import { useChangeShoppingList } from '@/features/offline/useShoppingList';

import { listTexts } from './texts';

/** Makes gestures on the list; false, and said, when they could not be kept (storage full). */
export function useShoppingGestures(): (...gestures: ShoppingGesture[]) => Promise<boolean> {
  const change = useChangeShoppingList();
  return useCallback(
    (...gestures) =>
      change(gestures).then(
        () => true,
        () => {
          Alert.alert(listTexts.notKept, listTexts.notKeptMessage);
          return false;
        },
      ),
    [change],
  );
}
