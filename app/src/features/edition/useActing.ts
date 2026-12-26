import { useEffect, useRef, useState } from 'react';

import { tick } from '@/ui/haptics';
import { UNDO_AFTER_MS } from '@/ui/Toast';

import type { CardAction, CardPlace } from './cardActions';
import type { StoryActions } from './useStoryActions';

type Options = {
  /** The event the bar is for (`storyKey`). */
  storyKey: string;
  run: StoryActions['run'];
  /** The next card is on its way, after « Pas pour moi »: nothing answers until it has stopped. */
  waits?: boolean;
  /** « Pas pour moi » was done, and its event is still in front. */
  onDismissed?: () => void;
};

export type Acting = {
  /** How many times each place was done here, which swells its icon. */
  counts: Partial<Record<CardPlace, number>>;
  press: (one: CardAction) => Promise<void>;
};

/**
 * What a touch on the bar of an event does (news-cards design D7): the action, then one vibration and
 * the swelling of its icon once it is done. A touch that follows closely does nothing: the second of a
 * double touch would undo the first, or act on the next event; nor does one on what is on its way.
 */
export function useActing({ storyKey, run, waits = false, onDismissed }: Options): Acting {
  const [counts, setCounts] = useState<Acting['counts']>({});
  /** Until when no touch answers. Not a state: the second may come before the next drawing. */
  const free = useRef(0);
  /** The actions on their way, each of its event. */
  const onTheirWay = useRef(new Set<string>());
  /** Null once the bar has left. */
  const inFront = useRef<string | null>(null);
  useEffect(() => {
    inFront.current = storyKey;
    return () => {
      inFront.current = null;
    };
  }, [storyKey]);

  const press = async ({ place, action }: CardAction) => {
    const name = `${place} ${storyKey}`;
    if (action === null || waits || Date.now() < free.current || onTheirWay.current.has(name)) {
      return;
    }
    if (action.reason === null) {
      free.current = Date.now() + UNDO_AFTER_MS;
    }
    onTheirWay.current.add(name);
    // « Non lue » is said by its state, as the unread mark of Mail.
    const done = await run(action, { quiet: place === 'unread' }).finally(() =>
      onTheirWay.current.delete(name),
    );
    // An answer may come once another event is in front, or none: nothing there was done.
    if (!done || inFront.current !== storyKey) {
      return;
    }
    free.current = Date.now() + UNDO_AFTER_MS;
    tick();
    setCounts((before) => ({ ...before, [place]: (before[place] ?? 0) + 1 }));
    if (action.key === 'dismiss') {
      onDismissed?.();
    }
  };
  return { counts, press };
}
