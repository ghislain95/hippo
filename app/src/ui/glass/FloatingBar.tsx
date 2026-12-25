import { useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { Rise } from '@/ui/motion/Rise';
import { Slide } from '@/ui/motion/Slide';
import { useBottomInset } from '@/ui/tabBar';
import { useTheme } from '@/ui/theme/useTheme';

import { useBarControlSize, useFloatingBottom } from './measures';

type Props = {
  children: ReactNode;
  /**
   * Told at each layout: how much of the screen it takes above the home indicator, for the end of the
   * page, what counts as seen and the message of an action. `useBarHeight` keeps it.
   */
  onHeight: (height: number) => void;
  /** It has left a page that stays: it is under the edge of the screen, neither touched nor read. */
  gone?: boolean;
  testID: string;
};

/**
 * The controls that float at the bottom of a screen without tabs (`useWithoutTabs`): away from its
 * sides, right above the home indicator, over the page, which stays readable and takes the touches
 * around them. They rise into place when they appear, as the tabs go down, and go down when they leave
 * a page that stays, at the pace of the row of categories of the review: by their place alone, since iOS
 * draws no glass under an opacity (glass-bars design D3). `PageFade` goes behind.
 */
export function FloatingBar({ children, onHeight, gone = false, testID }: Props) {
  const { spacing } = useTheme();
  const inset = useBottomInset();
  const bottom = useFloatingBottom();
  const control = useBarControlSize();
  const [height, setHeight] = useState(control);
  return (
    <Rise
      testID={testID}
      // From under the edge of the screen.
      from={bottom + control}
      pointerEvents="box-none"
      onLayout={({ nativeEvent }) => {
        setHeight(nativeEvent.layout.height);
        onHeight(nativeEvent.layout.height + bottom - inset);
      }}
      style={[styles.bar, { left: spacing.lg, right: spacing.lg, bottom }]}
    >
      <Slide
        testID={`${testID}-way`}
        // Clear of the edge of the screen: the glass has an edge and a shadow of its own.
        down={gone ? bottom + height + spacing.lg : 0}
        pointerEvents={gone ? 'none' : 'box-none'}
        accessibilityElementsHidden={gone}
        importantForAccessibility={gone ? 'no-hide-descendants' : 'auto'}
        style={[styles.controls, { gap: spacing.sm }]}
      >
        {children}
      </Slide>
    </Rise>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
});
