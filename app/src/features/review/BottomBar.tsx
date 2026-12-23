import type { ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  children: ReactNode;
  testID: string;
  /** Something of the same screen is right above it, with the line that parts them from the rest. */
  under?: boolean;
  /** Its height: the screen leaves as much free under its content. */
  onLayout: (event: LayoutChangeEvent) => void;
};

/**
 * What stays at hand at the bottom of a screen of the review, above the tab bar and over what scrolls
 * (review-deck design D7, D11). Drawn after the scroll view, which the native screen looks for first.
 */
export function BottomBar({ children, testID, under = false, onLayout }: Props) {
  const theme = useTheme();
  // In a tab, the inset counts the tab bar (conventions-app, « Routes et navigation »).
  const { bottom } = useSafeAreaInsets();
  return (
    <View
      testID={testID}
      onLayout={onLayout}
      style={[
        styles.bar,
        {
          bottom,
          borderTopWidth: under ? 0 : StyleSheet.hairlineWidth,
          paddingBottom: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          borderTopColor: theme.colors.border,
          backgroundColor: theme.colors.background,
        },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    left: 0,
    position: 'absolute',
    right: 0,
  },
});
