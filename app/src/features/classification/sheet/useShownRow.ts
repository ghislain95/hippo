import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollViewInstance,
  ViewInstance,
} from 'react-native';

import { useBottomInset } from '@/ui/tabBar';
import { useTheme } from '@/ui/theme/useTheme';
import { focusLater } from '@/ui/useFocusWhen';

import { frameInSheet, type Frame } from '../flight/windowFrame';
import { offsetToShow } from './showRow';

type Props = {
  scroll: RefObject<ScrollViewInstance | null>;
  content: RefObject<ViewInstance | null>;
  /** The row of the category `shown`, once it is drawn. */
  row: RefObject<ViewInstance | null>;
  /** What is laid over the top of the list, under the bar; 0 when it scrolls with it. */
  headHeight: number;
  /** Whether it was measured. */
  headTold: boolean;
  /** Whether it holds the categories of the draft. */
  chips: boolean;
  /** What floats over its bottom at rest, above the home indicator. */
  bottom: number;
  /** The keyboard, whose room under the content leaves with it. */
  keyboardHeight: number;
  /** The category is shown, there in the window. */
  onPlaced: (id: number, at: Frame) => void;
};

/**
 * Brings a category in sight in the tree, once chosen in what the field finds, and gives it VoiceOver's
 * focus, whose row is gone (filing-sheet design D4). At once: the list is another one.
 *
 * It also keeps each row under the finger when the chips over the list take or leave a line
 * (category-card design D8): a second touch lands on the row aimed at.
 */
export function useShownRow({
  scroll,
  content,
  row,
  headHeight,
  headTold,
  chips,
  bottom,
  keyboardHeight,
  onPlaced,
}: Props) {
  const { spacing } = useTheme();
  const barHeight = useHeaderHeight();
  const homeIndicator = useBottomInset();
  // iOS adds it under the content; the room for the keyboard already counts it.
  const inset = keyboardHeight > 0 ? 0 : homeIndicator;
  const height = useRef(0);
  /** A new one each time: the same category may be asked again. */
  const [asked, setAsked] = useState<{ id: number } | null>(null);
  const done = useRef(asked);
  /** Where the list is; null until it moves, at its top. */
  const offset = useRef<number | null>(null);
  /** A category was shown, and the head may still change for the list that came with it. */
  const placed = useRef(false);
  /** The head as it was at its last height. */
  const head = useRef({ headHeight, headTold, chips });
  /** The last row placed, and where it was told to be. */
  const told = useRef<{ id: number; at: Frame } | null>(null);
  /** Calls off the focus on its way to a row. */
  const focuses = useRef<() => void>(undefined);
  useEffect(() => () => focuses.current?.(), []);

  useLayoutEffect(() => {
    const was = head.current;
    const further = headHeight - was.headHeight;
    if (further === 0) {
      was.headTold ||= headTold;
      return;
    }
    head.current = { headHeight, headTold, chips };
    if (was.headTold && was.chips && chips && headHeight > 0) {
      const kept = (offset.current ?? -barHeight) + further;
      const y = Math.max(-barHeight, kept);
      offset.current = y;
      scroll.current?.scrollTo({ y, animated: false });
      if (y !== kept && told.current !== null) {
        // The list was at its top: the row goes up with the head, and what is on its way to it.
        const { id, at } = told.current;
        told.current = { id, at: { ...at, y: at.y - (y - kept) } };
        onPlaced(id, told.current.at);
      }
    } else if (placed.current) {
      // The effect below places it again.
      done.current = null;
    }
  }, [barHeight, chips, headHeight, headTold, onPlaced, scroll]);

  useEffect(() => {
    // The keyboard leaves first, and the room under the list with it.
    if (asked === null || done.current === asked || keyboardHeight > 0) {
      return;
    }
    done.current = asked;
    placed.current = true;
    if (content.current === null || row.current === null) {
      return;
    }
    const inner = content.current.getBoundingClientRect();
    const shown = row.current.getBoundingClientRect();
    const top = shown.y - inner.y;
    const y = offsetToShow({
      row: { top, height: shown.height },
      barHeight,
      headHeight,
      height: height.current,
      covered: inset + bottom + spacing.lg,
      contentHeight: inner.height + inset,
    });
    // Before iOS tells it: the head may change first.
    offset.current = y;
    scroll.current?.scrollTo({ y, animated: false });
    const at = frameInSheet(row.current);
    if (at !== null) {
      // Where it is once the list has gone there: the list starts at the top of its sheet.
      told.current = { id: asked.id, at: { ...at, y: at.y - shown.y + top - y } };
      onPlaced(asked.id, told.current.at);
    }
    // Not called off by what draws this again: the head may take another height until then.
    focuses.current?.();
    focuses.current = focusLater(() => row.current);
  }, [
    asked,
    barHeight,
    bottom,
    content,
    headHeight,
    inset,
    keyboardHeight,
    onPlaced,
    row,
    scroll,
    spacing,
  ]);

  return {
    shown: asked?.id ?? null,
    show: useCallback((id: number) => setAsked({ id }), []),
    /**
     * Another list under the head: from its top. A head that scrolls with it stays where it is, its field
     * right above what it finds.
     */
    toTop: useCallback(() => {
      placed.current = false;
      if (headHeight > 0) {
        scroll.current?.scrollTo({ y: -barHeight, animated: false });
      }
    }, [barHeight, headHeight, scroll]),
    onScroll: useCallback(({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = nativeEvent.contentOffset.y;
    }, []),
    onLayout: useCallback((event: LayoutChangeEvent) => {
      height.current = event.nativeEvent.layout.height;
    }, []),
  };
}
