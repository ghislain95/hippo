import { useRef, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, type View } from 'react-native';

import { useKeyboardHeight } from '@/features/capture/useKeyboardHeight';
import { useRevealFocused } from '@/features/capture/useRevealFocused';
import { useTheme } from '@/ui/theme/useTheme';

import { SendingNotice } from './SendingNotice';

/**
 * The content of a sheet with fields: the one being typed in stays above the keyboard, as in the
 * Capture sheet, which says why it is done this way.
 */
export function SheetScroll({ testID, children }: { testID: string; children: ReactNode }) {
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
      <SendingNotice />
    </>
  );
}
