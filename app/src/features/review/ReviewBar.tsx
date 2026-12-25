import { useRef } from 'react';
import { View } from 'react-native';

import { useCloseSheet, useIsShown } from '@/features/classification/useCloseSheet';
import type { FicheBarProps } from '@/features/fiche/FicheScreen';
import { FloatingBar } from '@/ui/glass/FloatingBar';

import { ItemButtons } from './CardButtons';
import { announcePassed } from './passedEvents';

const TEST_ID = 'fiche-review-bar';

/**
 * At the bottom of a fiche opened from a card of the review (review-deck design D7, D11): « Corriger »
 * above the fiche, « Bien rangé » back to the review, which then passes the card; at their right, what
 * the fiche itself keeps at hand.
 */
export function ReviewBar({ itemId, fixed, aside, onCorrect, onHeight }: FicheBarProps) {
  const isShown = useIsShown();
  const close = useCloseSheet();
  // Once: a second press, before the fiche is closed, would leave the review too.
  const passed = useRef(false);
  const pass = () => {
    // Pressed while « Corriger » opens: the sheet is already the screen shown.
    if (isShown() && !passed.current) {
      passed.current = true;
      announcePassed(itemId);
      close();
    }
  };
  const buttons = <ItemButtons even={aside === null} onCorrect={onCorrect} onPass={pass} />;
  return fixed ? (
    <FloatingBar testID={TEST_ID} onHeight={onHeight}>
      {buttons}
      {aside}
    </FloatingBar>
  ) : (
    <View testID={TEST_ID}>{buttons}</View>
  );
}
