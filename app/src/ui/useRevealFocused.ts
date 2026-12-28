import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import { Keyboard, TextInput, type View } from 'react-native';

import { revealOffset } from './revealOffset';
import { useTheme } from './theme/useTheme';
import { covered } from './useKeyboardHeight';

type Window = { y: number; height: number };
type ContentRef = RefObject<ComponentRef<typeof View> | null>;
type Measured = Pick<ComponentRef<typeof View>, 'measureInWindow'>;
/** What scrolls: a `ScrollView`, or a list that answers as one. */
type Scrolled = {
  getNativeScrollRef: () => Measured | null | undefined;
  scrollTo: (place: { y: number; animated: boolean }) => void;
};
type ScrollRef = RefObject<Scrolled | null>;

/**
 * Brings the field being typed in above the keyboard once it is shown: with a large text size, the
 * capture note is below it, and iOS does not move a React Native field by itself (seen on the
 * simulator). Waits for the keyboard to be there, the room under the content with it
 * (`useKeyboardHeight`). Answers what to call when the content changes size: a field grows with
 * its text. With `block`, what is typed in is only there: the whole of it is shown, what is under its
 * field too, and nothing moves while it is not drawn.
 */
export function useRevealFocused(
  scroll: ScrollRef,
  content: ContentRef,
  block?: ContentRef,
): () => void {
  const { spacing } = useTheme();
  const headerHeight = useHeaderHeight();
  const latest = useRef({ headerHeight, gap: spacing.sm });
  useEffect(() => {
    latest.current = { headerHeight, gap: spacing.sm };
  }, [headerHeight, spacing.sm]);
  /** What the keyboard covers once it is there; null while it is not. */
  const keyboard = useRef<number | null>(null);

  const reveal = useCallback(() => {
    if (keyboard.current !== null) {
      const shown = block === undefined ? TextInput.State.currentlyFocusedInput() : block.current;
      revealField(shown, scroll, content, { ...latest.current, height: keyboard.current });
    }
  }, [block, scroll, content]);

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', ({ endCoordinates }) => {
      keyboard.current = covered(endCoordinates);
      reveal();
    });
    const leaving = Keyboard.addListener('keyboardWillHide', () => {
      keyboard.current = null;
    });
    return () => {
      shown.remove();
      leaving.remove();
    };
  }, [reveal]);

  return reveal;
}

/** One scroll at most, from what is measured now; `height` is what the keyboard covers. */
function revealField(
  field: Measured | null | undefined,
  scroll: ScrollRef,
  content: ContentRef,
  { headerHeight, gap, height }: { headerHeight: number; gap: number; height: number },
): void {
  const list = scroll.current?.getNativeScrollRef();
  if (!field || !list || !content.current) {
    return;
  }
  void Promise.all([inWindow(field), inWindow(list), inWindow(content.current)]).then(
    ([input, frame, inner]) => {
      const y = revealOffset({
        headerHeight,
        gap,
        scrollTop: frame.y,
        contentTop: inner.y,
        // From the bottom of the sheet, which is the screen's: React Native measures a sheet's
        // views as if it started at the top of the screen, the keyboard does not.
        keyboardTop: frame.y + frame.height - height,
        field: { top: input.y, bottom: input.y + input.height },
      });
      if (y !== null) {
        scroll.current?.scrollTo({ y, animated: true });
      }
    },
  );
}

function inWindow(view: Measured): Promise<Window> {
  return new Promise((resolve) => {
    view.measureInWindow((_x, y, _width, height) => resolve({ y, height }));
  });
}
