import { useEffect, useLayoutEffect, useState } from 'react';
import { AccessibilityInfo, type ViewInstance } from 'react-native';

/**
 * A line of a card, named by its event's identifier; an older server gives none, and its edition
 * never changes once made: its place then.
 */
export const lineKey = (story: { id?: number }, index: number): string =>
  story.id === undefined ? `@${index}` : String(story.id);

/** The most lines a card draws: 10 events, all shown, or 10 next steps. */
const MOST = 10;

type LineRef = (view: ViewInstance | null) => void;

/**
 * VoiceOver's focus in a card of the edition (RG-122, RG-133): once the others are shown, on the
 * first of them (`firstOther`); once an event is dismissed here, on the line that took its place,
 * or on « N écartées · Revoir » when it was the last. `keys` names the lines drawn, in order: a
 * folded section keeps its number of lines, the dismissed one gives way to the next. The focus is
 * given at the first change of the lines after the dismissal, or not at all: nothing waits. The
 * same callbacks at each render, for the memoised lines.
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

  return { lines: focus.lines, dismissedAt: focus.dismissed, endLine: focus.end };
}

/** What the focus needs, held outside React: views and a gesture, no drawing depends on them. */
function createLineFocus() {
  const views: (ViewInstance | null)[] = [];
  let endView: ViewInstance | null = null;
  let keys: readonly string[] = [];
  /** The line just dismissed, and where it was. */
  let pending: { key: string; index: number } | null = null;

  return {
    lines: Array.from({ length: MOST * 2 }, (_, index): LineRef => (view) => {
      views[index] = view;
    }),
    dismissed: Array.from({ length: MOST * 2 }, (_, index) => () => {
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
    /** The view to focus once the lines changed after a dismissal; null otherwise. */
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
