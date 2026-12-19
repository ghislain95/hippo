import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';

import { tell } from '@/features/classification/dialogs';
import { followTexts } from '@/features/follow/texts';
import { useFollow } from '@/features/follow/useFollow';
import { markedStory, useStoryMarks, type StoryState } from '@/features/offline/useEditions';
import { useKeeping, type KeptPages } from '@/features/offline/useKept';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { useToast } from '@/ui/Toast';

import { acceptsAi, keptOf, keptView, proposedArticle } from './keep';
import type { Edition, EditionStory } from './stories';
import {
  dismissedText,
  doneTexts,
  keptText,
  storyActions,
  type StoryAction,
  type StoryActionKey,
} from './storyActions';
import { useUndoKeep } from './useUndoKeep';

type Options = {
  story: EditionStory;
  /** The edition it was read with: it names the event for a mark and for « Suivre ». */
  edition: Edition;
  state: StoryState;
  /** The pages of the edition in the library, or about to be; null until it is known. */
  pages: KeptPages | null;
  /** The event was just dismissed here: its line leaves the list. */
  onDismissed?: () => void;
};

export type StoryActions = {
  actions: StoryAction[];
  /**
   * Does an action and says it, with « Annuler » (edition-redesign design D9, D10); one that
   * cannot be done says why and does nothing. Resolves whether it was done. `quiet`: what it did
   * is shown elsewhere, without a message (the envelope in the bar of the screen of an event).
   */
  run: (action: StoryAction, options?: { quiet?: boolean }) => Promise<boolean>;
};

const NO_PAGE = { url: '', item: null, capture: null };

/** An « Annuler » that the iPhone could not keep says so, as the gesture itself does. */
function told(undone: Promise<unknown>): void {
  undone.catch(() => tell({ title: followTexts.notKept, message: followTexts.notKeptHint }));
}

/**
 * The actions of an event, bound (D9): read, unread, dismiss through the queue of the marks
 * (`useStoryMarks`); keep through the capture path of « Garder » with the article proposed, unkeep
 * through `useUndoKeep`; follow and unfollow through `useFollow`. The swipes, the long-press menu
 * and VoiceOver all run these.
 */
export function useStoryActions({
  story,
  edition,
  state,
  pages,
  onDismissed,
}: Options): StoryActions {
  const marks = useStoryMarks();
  const { keep } = useKeeping();
  const show = useToast();
  const offline = useSyncSelector((sync) => sync.kind === 'offline');
  const follow = useFollow(story, edition);
  const kept = pages === null ? null : keptOf(story, pages);
  const { undone: unkeep } = useUndoKeep(kept?.page ?? NO_PAGE, () => undefined);
  const canUndoKeep = kept === null ? false : keptView(kept, { offline }).canUndo;

  const actions = useMemo(
    () =>
      storyActions({
        story,
        markable: story.id !== undefined,
        state,
        kept,
        canUndoKeep,
        offline,
        follow: follow.state,
      }),
    [canUndoKeep, follow.state, kept, offline, state, story],
  );

  // The latest of everything: « Annuler » runs after the event has changed.
  const latest = useRef<{
    actions: StoryAction[];
    run: (action: StoryAction, quiet: boolean) => Promise<boolean>;
  }>(null);

  const undoBy = useCallback(
    (key: StoryActionKey) => () => {
      const action = latest.current?.actions.find((one) => one.key === key);
      if (action !== undefined) {
        void latest.current?.run(action, true);
      }
    },
    [],
  );

  // « Ne plus garder » asked while the capture is on its way: done once it is answered.
  const awaited = useRef<{ quiet: boolean } | null>(null);

  const run = useCallback(
    async (action: StoryAction, quiet: boolean): Promise<boolean> => {
      if (action.reason !== null) {
        show({ text: action.reason });
        return false;
      }
      if (action.later === true) {
        awaited.current = { quiet };
        return false;
      }
      const say = (text: string, undo: () => void) => {
        if (!quiet) {
          show({ text, undo });
        }
      };
      const marked = markedStory(edition, story);
      try {
        switch (action.key) {
          case 'read':
          case 'unread': {
            if (marked === null) {
              return false;
            }
            const read = action.key === 'read';
            await marks.setRead(marked, read);
            say(read ? doneTexts.read : doneTexts.unread, () => told(marks.setRead(marked, !read)));
            return true;
          }
          case 'dismiss': {
            if (marked === null) {
              return false;
            }
            const before = state.read;
            await marks.dismiss(marked);
            onDismissed?.();
            const followed = follow.state.kind === 'followed' || follow.state.kind === 'waiting';
            say(dismissedText(story, followed), () => told(marks.putBack(marked, before)));
            return true;
          }
          case 'keep': {
            const named = proposedArticle(story);
            if (named === null) {
              return false;
            }
            await keep(named.article.url);
            say(
              offline
                ? doneTexts.keptHere
                : keptText(named.name, acceptsAi(named.article) === true),
              undoBy('unkeep'),
            );
            return true;
          }
          case 'unkeep': {
            const url = kept?.named.article.url;
            if (url === undefined || !(await unkeep())) {
              return false;
            }
            say(doneTexts.unkept, () => told(keep(url)));
            return true;
          }
          case 'follow':
          case 'unfollow': {
            const outcome = await (action.key === 'follow' ? follow.follow() : follow.unfollow());
            if (outcome === 'limit') {
              show({ text: followTexts.limit });
            }
            if (outcome !== 'kept') {
              return false;
            }
            say(
              action.key === 'follow' ? doneTexts.followed : doneTexts.unfollowed,
              undoBy(action.key === 'follow' ? 'unfollow' : 'follow'),
            );
            return true;
          }
        }
      } catch {
        // The queue could not be written: nothing was done.
        tell({ title: followTexts.notKept, message: followTexts.notKeptHint });
        return false;
      }
    },
    [
      edition,
      follow,
      keep,
      kept,
      marks,
      offline,
      onDismissed,
      show,
      state.read,
      story,
      undoBy,
      unkeep,
    ],
  );

  useLayoutEffect(() => {
    latest.current = { actions, run };
  });

  // What was on its way is answered: the awaited « Ne plus garder » is done, or says why not; an
  // article no longer kept leaves nothing to do.
  useEffect(() => {
    const asked = awaited.current;
    if (asked === null) {
      return;
    }
    const unkeepNow = actions.find((one) => one.key === 'unkeep');
    if (unkeepNow?.later === true) {
      return;
    }
    awaited.current = null;
    if (unkeepNow !== undefined) {
      void run(unkeepNow, asked.quiet);
    }
  }, [actions, run]);

  return useMemo(
    () => ({ actions, run: (action, options) => run(action, options?.quiet ?? false) }),
    [actions, run],
  );
}
