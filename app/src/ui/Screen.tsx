import { useState, type ReactNode, type Ref } from 'react';
import {
  ScrollView,
  StyleSheet,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type ScrollViewProps,
} from 'react-native';

import type { ScrollPosition } from './motion/scroll';
import { TrackedScrollView } from './motion/TrackedScrollView';
import { ScrollLockContext } from './scrollLock';
import { useTheme } from './theme/useTheme';

type Props = Pick<
  ScrollViewProps,
  // For what follows its scroll (`useReveals`, `useDive`).
  'onTouchStart' | 'onScrollBeginDrag' | 'onScrollEndDrag' | 'onMomentumScrollEnd'
> & {
  children: ReactNode;
  testID?: string;
  /** To scroll it (`ScrollToTop`). */
  ref?: Ref<ScrollViewInstance>;
  /** Its height on screen, and the height of its content: to scroll it within them. */
  onLayout?: (event: LayoutChangeEvent) => void;
  onContentSizeChange?: (width: number, height: number) => void;
  /** Where it writes how far it is scrolled, for what follows it (`useParallax`). */
  position?: ScrollPosition;
};

/**
 * A scrolling screen on the theme's background, its content kept clear of the notch and the
 * home indicator by iOS, so that a large text size never cuts it. A row swiped sideways stops its
 * scroll (`useScrollLock`).
 */
export function Screen({ children, position, ...given }: Props) {
  const theme = useTheme();
  const [locked, setLocked] = useState(false);
  const scroll = {
    ...given,
    children,
    scrollEnabled: !locked,
    style: { backgroundColor: theme.colors.background },
    contentInsetAdjustmentBehavior: 'automatic',
    // The top is above the zero offset, under the native header, where React Native would stop a
    // scroll command.
    scrollToOverflowEnabled: true,
    contentContainerStyle: [styles.content, { padding: theme.spacing.lg, gap: theme.spacing.lg }],
  } as const;
  return (
    <ScrollLockContext.Provider value={setLocked}>
      {position === undefined ? (
        <ScrollView {...scroll} />
      ) : (
        <TrackedScrollView {...scroll} position={position} />
      )}
    </ScrollLockContext.Provider>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
  },
});
