import type { RefObject } from 'react';
import type { ViewInstance } from 'react-native';

/** A line of an edition, as what follows its cards reaches it. */
type Line = {
  /** Where it is, that a swipe does not move. */
  readonly place: RefObject<ViewInstance | null>;
  /** What VoiceOver reads of it. */
  readonly button: RefObject<ViewInstance | null>;
  /** Puts it over the lines beside it. */
  readonly raise: (over: boolean) => void;
  /** Settles it; at rest again with false. */
  readonly settle: (now: boolean) => void;
};

/** The lines of an edition that are drawn, each by the event it shows (`storyKey`). */
export type Lines = ReturnType<typeof createLines>;

/** Outside React: where a line is draws nothing. */
export function createLines() {
  const drawn = new Map<string, Line>();
  /** The one over the others. */
  let over: Line | null = null;
  return {
    /** Holds a line until the function it gives back is called. */
    hold: (key: string, line: Line) => {
      drawn.set(key, line);
      return () => {
        if (drawn.get(key) === line) {
          drawn.delete(key);
        }
      };
    },
    of: (key: string): Line | null => drawn.get(key) ?? null,
    /** Puts this line over the others, and the one that was back among them; none with null. */
    raise: (key: string | null) => {
      const line = key === null ? null : (drawn.get(key) ?? null);
      if (line !== over) {
        over?.raise(false);
        line?.raise(true);
        over = line;
      }
    },
  };
}
