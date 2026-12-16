import { usePreventRemove } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert } from 'react-native';

import { useCloseSheet } from '@/features/classification/useCloseSheet';

import type { Draft } from './draft';

/**
 * The ways out of « Organiser » (category-order design D7). Returns the chosen one, « Annuler » or
 * « Terminé », which asks nothing; any other with changes asks first, and does nothing while they
 * are being sent.
 */
export function useLeaveArrangement(draft: Draft, changed: boolean, sending: boolean): () => void {
  const close = useCloseSheet();
  // The draft let go, not a mere flag: the screen can outlive its closing, when a link put another
  // one above it, and what is changed there afterwards must be held again.
  const [left, setLeft] = useState<Draft | null>(null);
  const asking = useRef(false);

  const letClose = usePreventRemove(changed && left !== draft, ({ repeat }) => {
    if (sending || asking.current) {
      return;
    }
    asking.current = true;
    Alert.alert('Abandonner ton rangement ?', undefined, [
      {
        text: 'Continuer',
        style: 'cancel',
        onPress: () => {
          asking.current = false;
        },
      },
      {
        text: 'Abandonner',
        style: 'destructive',
        onPress: () => {
          asking.current = false;
          setLeft(draft);
          repeat();
        },
      },
    ]);
  });

  return () => {
    // Both: the prevention is lifted before the closing is asked (`usePreventRemove`).
    setLeft(draft);
    letClose();
    close();
  };
}
