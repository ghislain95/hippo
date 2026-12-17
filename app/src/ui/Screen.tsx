import type { ReactNode, Ref } from 'react';
import { ScrollView, StyleSheet, type ScrollViewInstance } from 'react-native';

import { useTheme } from './theme/useTheme';

type Props = {
  children: ReactNode;
  testID?: string;
  /** To scroll it (`ScrollToTop`). */
  ref?: Ref<ScrollViewInstance>;
};

/**
 * A scrolling screen on the theme's background, its content kept clear of the notch and the
 * home indicator by iOS, so that a large text size never cuts it.
 */
export function Screen({ children, testID, ref }: Props) {
  const theme = useTheme();
  return (
    <ScrollView
      ref={ref}
      testID={testID}
      style={{ backgroundColor: theme.colors.background }}
      contentInsetAdjustmentBehavior="automatic"
      // The top is above the zero offset, under the native header, where React Native would stop a
      // scroll command.
      scrollToOverflowEnabled
      contentContainerStyle={[styles.content, { padding: theme.spacing.lg, gap: theme.spacing.lg }]}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
  },
});
