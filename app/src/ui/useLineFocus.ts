import { useEffect, useLayoutEffect, useState } from 'react';
import { AccessibilityInfo, type ViewInstance } from 'react-native';

/** The most lines a list draws: a card of the edition, 10 events, all shown, or 10 next steps. */
const MOST = 10;

type LineRef = (view: ViewInstance | null) => void;

/**
 * VoiceOver's focus in a list whose lines can leave it (RG-122, RG-133; reading-gestures design
 * D8): once more lines are shown, on the first of them (`firstOther`); once a line left the list
 * here (an event dismissed), on the line that took its place, or on the end line (`endLine`, « N
 * écartées · Revoir ») when it was the last. `keys` names the lines drawn, in order, each without a
 * space: a folded list keeps its number of lines, the one that left gives way to the next. The
 * focus is given at the first change of the lines after the leaving, or not at all: nothing waits.
 * The same callbacks at each render, for the memoised lines.
 */
export function useLineFocus(keys: readonly string[], firstOther: number | null) {
  const [focus] = useState(createLineFocus);
  const drawn = keys.join(' ');
  useLayoutEffect(() => focus.drawn(keys));

  useEffect(() => {
    if (firstOther === null) {
      return;
    }
    return focusLater(() => focus.line(firstOther));
  }, [firstOther, focus]);

  useEffect(() => {
    const target = focus.afterChange(drawn.length === 0 ? [] : drawn.split(' '));
    return target === null ? undefined : focusLater(target);
  }, [drawn, focus]);

  return { lines: focus.lines, leftAt: focus.left, endLine: focus.end };
}

/** What the focus needs, held outside React: views and a gesture, no drawing depends on them. */
function createLineFocus() {
  const views: (ViewInstance | null)[] = [];
  let endView: ViewInstance | null = null;
  let keys: readonly string[] = [];
  /** The line that just left, and where it was. */
  let pending: { key: string; index: number } | null = null;

  return {
    lines: Array.from({ length: MOST * 2 }, (_, index): LineRef => (view) => {
      views[index] = view;
    }),
    left: Array.from({ length: MOST * 2 }, (_, index) => () => {
      const key = keys[index];
      pending = key === undefined ? null : { key, index };
    }),
    end: ((view) => {
      endView = view;
    }) as LineRef,
    drawn: (now: readonly string[]) => {
      keys = now;
    },
    line: (index: number) => views[index] ?? null,
    /** The view to focus once the lines changed after a line left; null otherwise. */
    afterChange: (now: readonly string[]): (() => ViewInstance | null) | null => {
      const was = pending;
      pending = null;
      if (was === null || now.includes(was.key)) {
        return null;
      }
      return () => (was.index < now.length ? (views[was.index] ?? null) : endView);
    },
  };
}

/** In a later task: React Native (0.88) sends the event before it mounts what was just drawn. */
function focusLater(view: () => ViewInstance | null): () => void {
  const sending = setTimeout(() => {
    const target = view();
    if (target !== null) {
      AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
    }
  }, 0);
  return () => clearTimeout(sending);
}
