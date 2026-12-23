import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { useCloseSheet, useIsShown } from '@/features/classification/useCloseSheet';
import type { FicheBarProps } from '@/features/fiche/FicheScreen';
import { useTheme } from '@/ui/theme/useTheme';

import { BottomBar } from './BottomBar';
import { ItemButtons } from './CardButtons';
import { announcePassed } from './passedEvents';

const TEST_ID = 'fiche-review-bar';

/**
 * At the bottom of a fiche opened from a card of the review (review-deck design D7, D11): « Corriger »
 * above the fiche, « Bien rangé » back to the review, which then passes the card; at their right, what
 * the fiche itself keeps at hand.
 */
export function ReviewBar({ itemId, fixed, aside, onCorrect, onLayout }: FicheBarProps) {
  const theme = useTheme();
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
      {aside === null ? (
        buttons
      ) : (
        <View style={[styles.row, { gap: theme.spacing.sm }]}>
          <View style={styles.buttons}>{buttons}</View>
          {/* As high as the space a button keeps above it. */}
          <View style={{ paddingTop: theme.spacing.sm }}>{aside}</View>
        </View>
      )}
    </BottomBar>
  ) : (
    <View testID={TEST_ID}>{buttons}</View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  buttons: {
    flex: 1,
  },
});
