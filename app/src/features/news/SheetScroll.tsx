import { useRef, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, type View } from 'react-native';

import { useRevealFocused } from '@/features/capture/useRevealFocused';
import { ScrollToTop } from '@/ui/ScrollToTop';
import { useTheme } from '@/ui/theme/useTheme';
import { useKeyboardHeight } from '@/ui/useKeyboardHeight';

import { NoticeBar } from './NoticeBar';

type Props = {
  testID: string;
  /** The sheet goes back to its top, where a field says why, each time this changes. */
  refusals?: number;
  children: ReactNode;
};

/**
 * The content of a sheet with fields: the one being typed in stays above the keyboard, as in the
 * Capture sheet, which says why it is done this way.
 */
export function SheetScroll({ testID, refusals = 0, children }: Props) {
  const theme = useTheme();
  const keyboardHeight = useKeyboardHeight();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const reveal = useRevealFocused(scroll, content);
  return (
    <>
      <ScrollView
        ref={scroll}
        innerViewRef={content}
        testID={testID}
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        scrollToOverflowEnabled
        onContentSizeChange={reveal}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: theme.spacing.lg,
          paddingBottom: theme.spacing.lg + keyboardHeight,
          gap: theme.spacing.lg,
        }}
      >
        {children}
      </ScrollView>
      <ScrollToTop screen={scroll} when={refusals} animated />
      <NoticeBar />
    </>
  );
}
