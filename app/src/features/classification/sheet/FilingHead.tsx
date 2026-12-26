import { useHeaderHeight } from 'expo-router/react-navigation';
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/ui/theme/useTheme';

import { EDGE } from './FilingKinds';

/** The height of a line, in sizes of its text, as iOS draws it. */
const LINE = 1.2;

/**
 * How much of the list the head covers under the bar of the sheet, its fade included, and what it tells
 * it to: until it is laid out, nearly what it is known to be, so that the list does not jump then.
 */
export function useHeadHeight(): [height: number, onHeight: (height: number) => void] {
  const { spacing, sizes, textSizes } = useTheme();
  const { fontScale } = useWindowDimensions();
  const barHeight = useHeaderHeight();
  const [told, setTold] = useState<number | null>(null);
  const kinds =
    LINE * (textSizes.caption + textSizes.callout) * fontScale +
    spacing.xxs +
    2 * (spacing.md + EDGE);
  const field = sizes.target + 2 * EDGE;
  const known = spacing.sm + kinds + spacing.md + field;
  return [(told === null ? known : told - barHeight) + spacing.md, setTold];
}

type Props = { children: ReactNode; onHeight: (height: number) => void };

/**
 * What stays over the list while it scrolls, under the bar of the sheet (filing-sheet design D6): the
 * colour of the page behind it, up to the top of the sheet, then a short fade where the list goes under
 * it. After the list, which the native screen looks for first.
 */
export function FilingHead({ children, onHeight }: Props) {
  const { colors, spacing } = useTheme();
  const barHeight = useHeaderHeight();
  return (
    <View
      testID="filing-head"
      onLayout={({ nativeEvent }) => onHeight(nativeEvent.layout.height)}
      style={[styles.head, { backgroundColor: colors.background }]}
    >
      <View
        // Not on the head itself: the fade is placed from its height, which React Native counts
        // without the padding.
        style={{
          gap: spacing.md,
          paddingTop: barHeight + spacing.sm,
          paddingHorizontal: spacing.lg,
        }}
      >
        {children}
      </View>
      <View
        testID="filing-head-fade"
        pointerEvents="none"
        style={[
          styles.fade,
          {
            height: spacing.md,
            backgroundImage: `linear-gradient(to bottom, ${colors.background}, ${colors.background}00)`,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  fade: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: '100%',
  },
});
