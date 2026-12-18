import { useState, type ReactNode, type Ref } from 'react';
import { ScrollView, StyleSheet, type ScrollViewInstance } from 'react-native';

import { ScrollLockContext } from './scrollLock';
import { useTheme } from './theme/useTheme';

type Props = {
  children: ReactNode;
  testID?: string;
  /** To scroll it (`ScrollToTop`). */
  ref?: Ref<ScrollViewInstance>;
};

/**
 * A scrolling screen on the theme's background, its content kept clear of the notch and the
 * home indicator by iOS, so that a large text size never cuts it. A row swiped sideways stops its
 * scroll (`useScrollLock`).
 */
export function Screen({ children, testID, ref }: Props) {
  const theme = useTheme();
  const [locked, setLocked] = useState(false);
  return (
    <ScrollLockContext.Provider value={setLocked}>
      <ScrollView
        ref={ref}
        testID={testID}
        scrollEnabled={!locked}
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        // The top is above the zero offset, under the native header, where React Native would stop a
        // scroll command.
        scrollToOverflowEnabled
        contentContainerStyle={[
          styles.content,
          { padding: theme.spacing.lg, gap: theme.spacing.lg },
        ]}
      >
        {children}
      </ScrollView>
    </ScrollLockContext.Provider>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
  },
});
