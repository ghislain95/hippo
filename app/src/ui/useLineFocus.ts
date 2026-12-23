import { useEffect, useLayoutEffect, useState } from 'react';
import { AccessibilityInfo, type ViewInstance } from 'react-native';

type LineRef = (view: ViewInstance | null) => void;

/**
 * VoiceOver's focus in a list whose lines can leave it (RG-122, RG-133; reading-gestures design
 * D8): once more lines are shown, on the first of them (`firstOther`); once a line left the list
 * here (an event dismissed), on the line that took its place, or on the end line (`endLine`, « N
 * écartées · Revoir ») when it was the last. `keys` names the lines drawn, in order, each without a
 * space: a folded list keeps its number of lines, the one that left gives way to the next. The
 * focus is given at the first change of the lines after the leaving, or not at all: nothing waits.
 * One callback for each line drawn, however many, the same at each render for the memoised lines.
 */
export function useLineFocus(keys: readonly string[], firstOther: number | null) {
  const [focus] = useState(createLineFocus);
  const { lines, left } = focus.callbacksFor(keys.length);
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

  return { lines, leftAt: left, endLine: focus.end };
}

/** What the focus needs, held outside React: views and a gesture, no drawing depends on them. */
function createLineFocus() {
  const views: (ViewInstance | null)[] = [];
  const lines: LineRef[] = [];
  const left: (() => void)[] = [];
  let endView: ViewInstance | null = null;
  let keys: readonly string[] = [];
  /** The line that just left, and where it was. */
  let pending: { key: string; index: number } | null = null;

  return {
    /** Those of the first `count` lines, at least: made once, kept when the list gets shorter. */
    callbacksFor: (count: number) => {
      for (let index = lines.length; index < count; index += 1) {
        lines.push((view) => {
          views[index] = view;
        });
        left.push(() => {
          const key = keys[index];
          pending = key === undefined ? null : { key, index };
        });
      }
      return { lines, left };
    },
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
