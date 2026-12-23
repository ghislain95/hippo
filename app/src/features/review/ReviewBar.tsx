import { useRef } from 'react';
import { View } from 'react-native';

import { useCloseSheet, useIsShown } from '@/features/classification/useCloseSheet';
import type { FicheBarProps } from '@/features/fiche/FicheScreen';

import { BottomBar } from './BottomBar';
import { ItemButtons } from './CardButtons';
import { announcePassed } from './passedEvents';

const TEST_ID = 'fiche-review-bar';

/**
 * At the bottom of a fiche opened from a card of the review (review-deck design D7, D11): « Corriger »
 * above the fiche, « Bien rangé » back to the review, which then passes the card.
 */
export function ReviewBar({ itemId, fixed, onCorrect, onLayout }: FicheBarProps) {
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
  const buttons = <ItemButtons onCorrect={onCorrect} onPass={pass} />;
  return fixed ? (
    <BottomBar testID={TEST_ID} onLayout={onLayout}>
      {buttons}
    </BottomBar>
  ) : (
    <View testID={TEST_ID}>{buttons}</View>
  );
}
