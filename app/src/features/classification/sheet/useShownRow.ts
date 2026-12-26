import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { LayoutChangeEvent, ScrollViewInstance, ViewInstance } from 'react-native';

import { useBottomInset } from '@/ui/tabBar';
import { useTheme } from '@/ui/theme/useTheme';
import { focusLater } from '@/ui/useFocusWhen';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { offsetToShow } from './showRow';

type Props = {
  scroll: RefObject<ScrollViewInstance | null>;
  content: RefObject<ViewInstance | null>;
  /** The row of the category `shown`, once it is drawn. */
  row: RefObject<ViewInstance | null>;
  /** What is laid over the top of the list, under the bar; 0 when it scrolls with it. */
  headHeight: number;
  /** What floats over its bottom at rest, above the home indicator. */
  bottom: number;
  /** The keyboard, whose room under the content leaves with it. */
  keyboardHeight: number;
};

/**
 * Brings a category in sight in the tree, once chosen in what the field finds, and gives it VoiceOver's
 * focus, whose row is gone (filing-sheet design D4). At once: the list is another one.
 */
export function useShownRow({ scroll, content, row, headHeight, bottom, keyboardHeight }: Props) {
  const { spacing } = useTheme();
  const barHeight = useHeaderHeight();
  const homeIndicator = useBottomInset();
  // iOS adds it under the content; the room for the keyboard already counts it.
  const inset = keyboardHeight > 0 ? 0 : homeIndicator;
  const height = useRef(0);
  /** A new one each time: the same category may be asked again. */
  const [asked, setAsked] = useState<{ id: number } | null>(null);
  const done = useRef(asked);
  const reducedMotion = useReducedMotion();
  /** Asked for its end, until its content has the size of what was just added there. */
  const ending = useRef(false);

  useEffect(() => {
    // The keyboard leaves first, and the room under the list with it.
    if (asked === null || done.current === asked || keyboardHeight > 0) {
      return;
    }
    done.current = asked;
    if (content.current === null || row.current === null) {
      return;
    }
    const inner = content.current.getBoundingClientRect();
    const shown = row.current.getBoundingClientRect();
    scroll.current?.scrollTo({
      y: offsetToShow({
        row: { top: shown.y - inner.y, height: shown.height },
        barHeight,
        headHeight,
        height: height.current,
        covered: inset + bottom + spacing.lg,
        contentHeight: inner.height + inset,
      }),
      animated: false,
    });
    return focusLater(() => row.current);
  }, [asked, barHeight, bottom, content, headHeight, inset, keyboardHeight, row, scroll, spacing]);

  return {
    shown: asked?.id ?? null,
    show: useCallback((id: number) => setAsked({ id }), []),
    /**
     * Another list under the head: from its top. A head that scrolls with it stays where it is, its field
     * right above what it finds.
     */
    toTop: useCallback(() => {
      if (headHeight > 0) {
        scroll.current?.scrollTo({ y: -barHeight, animated: false });
      }
    }, [barHeight, headHeight, scroll]),
    /** Its end, where something has just been added, over the keyboard as much as over the button. */
    toEnd: useCallback(() => {
      ending.current = true;
    }, []),
    /** To be called when its content changes size; whether it went to its end. */
    onContentSizeChange: useCallback(
      (contentHeight: number): boolean => {
        const goes = ending.current;
        ending.current = false;
        if (goes) {
          // Not `scrollToEnd`: with `scrollToOverflowEnabled`, a short list would go under the bar.
          const y = Math.max(-barHeight, contentHeight + inset - height.current);
          scroll.current?.scrollTo({ y, animated: !reducedMotion });
        }
        return goes;
      },
      [barHeight, inset, reducedMotion, scroll],
    ),
    onLayout: useCallback((event: LayoutChangeEvent) => {
      height.current = event.nativeEvent.layout.height;
    }, []),
  };
}
