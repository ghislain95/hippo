import { useCallback, useRef, useState } from 'react';

import type { components } from '@/api/schema.gen';
import { useFollowActions, useFollows } from '@/features/offline/useFollows';
import { useNow } from '@/ui/useNow';

import { followStateOf, placeOf, type FollowState } from './view';

type Edition = components['schemas']['Edition'];
type EditionStory = components['schemas']['EditionStory'];

/**
 * What `follow` did: sent (through the queue), or nothing, because ten are followed or it cannot
 * be.
 */
export type FollowOutcome = 'kept' | 'limit' | 'nothing';

export type UseFollow = {
  state: FollowState;
  /**
   * « Suivre », or the taking up again of a stopped followed event of that event, through the
   * queue, with or without network. Sends nothing at ten (`limit`), or when there is nothing to
   * follow, or while a gesture is being kept. Rejects when the gesture cannot be kept on the
   * iPhone.
   */
  follow: () => Promise<FollowOutcome>;
  /** « Ne plus suivre », without confirmation, as `follow`. */
  unfollow: () => Promise<FollowOutcome>;
  /** A gesture is being kept: another one would be ignored. */
  pending: boolean;
};

/**
 * Following an event of an edition (RG-128, news-follow design D14): what is followed of it, and
 * the gestures. `FollowRow` is one of its clients; a swipe or a menu may be another. `story` is an
 * event of `edition` as it was read with it: its place is found by its identity.
 */
export function useFollow(story: EditionStory, edition: Edition): UseFollow {
  const now = useNow();
  const { value } = useFollows();
  const actions = useFollowActions();
  const state = followStateOf(edition, story, value ?? null, now);
  const [pending, setPending] = useState(false);
  // Not a state: a second press may come before the next drawing.
  const busy = useRef(false);

  const run = useCallback(async (gesture: () => Promise<unknown>): Promise<FollowOutcome> => {
    if (busy.current) {
      return 'nothing';
    }
    busy.current = true;
    setPending(true);
    try {
      await gesture();
      return 'kept';
    } finally {
      busy.current = false;
      setPending(false);
    }
  }, []);

  const follow = useCallback(async (): Promise<FollowOutcome> => {
    if (state.kind === 'limit') {
      return 'limit';
    }
    if (state.kind !== 'notFollowed') {
      return 'nothing';
    }
    const { resume } = state;
    if (resume !== null) {
      return run(() => actions.resume(resume));
    }
    const place = placeOf(edition, story);
    if (place === null || place.step) {
      return 'nothing';
    }
    const { section, position } = place;
    return run(() =>
      actions.follow({ date: edition.date, madeAt: edition.made_at, section, position }),
    );
  }, [actions, edition, run, state, story]);

  const unfollow = useCallback(async (): Promise<FollowOutcome> => {
    if (state.kind !== 'followed' && state.kind !== 'waiting') {
      return 'nothing';
    }
    const { id } = state;
    return run(() => actions.stop(id));
  }, [actions, run, state]);

  return { state, follow, unfollow, pending };
}
