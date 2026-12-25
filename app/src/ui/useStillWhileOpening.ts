import { useNavigation, useRoute, type NativeStackNavigationProp } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';
import { useEffect, useState } from 'react';

/** The longest a page keeps still (ms): iOS may never tell that it is covered. */
const LONGEST_MS = 1_500;

/**
 * What a page shows, kept as it was from the touch that opens a screen over it until that screen covers
 * it (cards-that-open design D3). A card still see-through as it grows would otherwise show the page
 * changing under it, for what the opening itself changed: the item is « En cours », its card has gone.
 * Only the drawing waits, nothing that is read or written. Another tab or a sheet holds nothing: no
 * screen grows from the page, and it would say what is no longer true.
 */
export function useStillWhileOpening<T>(value: T): T {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, undefined>>>();
  const { key } = useRoute();
  const onTop = useNavigationState((state) => state.routes[state.index]?.key === key);
  const [wasOnTop, setWasOnTop] = useState(onTop);
  const [held, setHeld] = useState<{ value: T } | null>(null);
  if (onTop !== wasOnTop) {
    // Set while drawing, as React advises: the page is never drawn with what comes next.
    setWasOnTop(onTop);
    setHeld(onTop ? null : { value });
  }

  useEffect(() => {
    if (held === null) {
      return;
    }
    const free = () => setHeld(null);
    const longest = setTimeout(free, LONGEST_MS);
    // Covered: the end of a return may still come late, once the next card is touched.
    const stop = navigation.addListener('transitionEnd', ({ data }) => {
      if (data.closing) {
        free();
      }
    });
    return () => {
      clearTimeout(longest);
      stop();
    };
  }, [held, navigation]);

  return held === null ? value : held.value;
}
