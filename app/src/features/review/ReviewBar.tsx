import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { useCloseSheet, useIsShown } from '@/features/classification/useCloseSheet';
import type { FicheBarProps } from '@/features/fiche/FicheScreen';
import { onItem } from '@/features/fiche/itemEvents';
import { FloatingBar } from '@/ui/glass/FloatingBar';

import { ItemButtons } from './CardButtons';
import { announceLater, announcePassed } from './passedEvents';

const TEST_ID = 'fiche-review-bar';

/**
 * At the bottom of a fiche opened from a card of the review (review-deck design D7, D11): « Corriger »
 * above the fiche, « Plus tard » and « Bien rangé » back to the review, which then puts the card off or
 * passes it; at their right, what the fiche itself keeps at hand.
 */
export function ReviewBar({
  itemId,
  fixed,
  aside,
  gone,
  onCorrect,
  onHeight,
  onInk,
}: FicheBarProps) {
  const isShown = useIsShown();
  const close = useCloseSheet();
  // Once: a second press, before the fiche is closed, would leave the review too.
  const settled = useRef(false);
  const settle = (announce: (itemId: string) => void) => () => {
    // Pressed while « Corriger » opens: the sheet is already the screen shown.
    if (isShown() && !settled.current) {
      settled.current = true;
      announce(itemId);
      close();
    }
  };
  // To be analysed again tonight, its item has left the review: nothing is left to settle here.
  useEffect(
    () =>
      onItem((event) => {
        if (event.kind === 'analysisAsked' && event.itemId === itemId) {
          close();
        }
      }),
    [close, itemId],
  );
  const buttons = (
    <ItemButtons
      onLater={settle(announceLater)}
      onCorrect={onCorrect}
      onPass={settle(announcePassed)}
      onPassLayout={({ nativeEvent: { layout } }) =>
        onInk({ middle: layout.x + layout.width / 2, height: layout.height })
      }
    />
  );
  return fixed ? (
    <FloatingBar testID={TEST_ID} gone={gone} onHeight={onHeight}>
      {buttons}
      {aside}
    </FloatingBar>
  ) : (
    <View testID={TEST_ID}>{buttons}</View>
  );
}
