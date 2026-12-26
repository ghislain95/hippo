import { useCallback, useEffect, useMemo, useRef } from 'react';

import { tell } from '@/features/classification/dialogs';
import { followTexts } from '@/features/follow/texts';
import { useFollow } from '@/features/follow/useFollow';
import { followOf } from '@/features/follow/view';
import { markedStory, useStoryMarks, type StoryState } from '@/features/offline/useEditions';
import { useFollowActions } from '@/features/offline/useFollows';
import { useKeeping, type KeptPages } from '@/features/offline/useKept';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { UNDO_AFTER_MS, useToast, useToastBack } from '@/ui/Toast';

import { acceptsAi, keptOf, proposedArticle } from './keep';
import { storyKey } from './navigation';
import type { Edition, EditionStory, NamedArticle } from './stories';
import { dismissedText, doneTexts, keptText, storyActions, type StoryAction } from './storyActions';
import { useUndoKeep } from './useUndoKeep';

type Options = {
  story: EditionStory;
  /** The edition it was read with: it names the event for a mark and for « Suivre ». */
  edition: Edition;
  state: StoryState;
  /** The pages of the edition in the library, or about to be; null until it is known. */
  pages: KeptPages | null;
  /** The medium chosen in « Autre média », that « Garder » keeps; the one proposed without it. */
  chosen?: NamedArticle | null;
  /** « Annuler » of a dismissal puts the event back read, whatever it was: on its card. */
  putsBackRead?: boolean;
  /** The event was just dismissed here: its line leaves the list. */
  onDismissed?: () => void;
  /**
   * « Annuler » was touched in the message of an action done here: the event it was done to
   * (`storyKey`), which may not be the one here since. Not once this screen is left.
   */
  onUndone?: (key: string) => void;
};

export type StoryActions = {
  actions: StoryAction[];
  /**
   * Does an action and says it, with « Annuler » (edition-redesign design D9, D10); one that
   * cannot be done says why and does nothing. Resolves whether it was done. `quiet`: what it did
   * is shown elsewhere, without a message (« Non lue », in the bar of actions).
   */
  run: (action: StoryAction, options?: { quiet?: boolean }) => Promise<boolean>;
};

/** An « Annuler » that the iPhone could not keep says so, as the gesture itself does. */
function told(undone: Promise<unknown>): void {
  undone.catch(() => tell({ title: followTexts.notKept, message: followTexts.notKeptHint }));
}

/**
 * The actions of an event, bound (D9): read, unread, dismiss, put back through the queue of the marks
 * (`useStoryMarks`); keep through the capture path of « Garder » with the article proposed, unkeep
 * through `useUndoKeep`; follow and unfollow through `useFollow`. The swipes, the long-press menu
 * and VoiceOver all run these.
 */
export function useStoryActions({
  story,
  edition,
  state,
  pages,
  chosen = null,
  putsBackRead = false,
  onDismissed,
  onUndone,
}: Options): StoryActions {
  const marks = useStoryMarks();
  const { keep } = useKeeping();
  const show = useToast();
  const takeBack = useToastBack();
  const offline = useSyncSelector((sync) => sync.kind === 'offline');
  const follow = useFollow(story, edition);
  const { stopOf, resumeOf } = useFollowActions();
  const { undo: unkeep } = useUndoKeep();
  const kept = pages === null ? null : keptOf(story, pages);
  // The latest: « Annuler » comes long after the drawing its action was done in.
  const toldUndone = useRef(onUndone);
  useEffect(() => {
    toldUndone.current = onUndone;
    return () => {
      toldUndone.current = undefined;
    };
  }, [onUndone]);

  const actions = useMemo(
    () =>
      storyActions({
        story,
        markable: story.id !== undefined,
        state,
        kept,
        offline,
        follow: follow.state,
      }),
    [follow.state, kept, offline, state, story],
  );

  const run = useCallback(
    async (action: StoryAction, quiet: boolean): Promise<boolean> => {
      if (action.reason !== null) {
        show({ text: action.reason });
        return false;
      }
      const key = storyKey(edition, story);
      // Each `undo` carries what it undoes: another event may be in front by then, or none.
      const say = (text: string, undo: () => void, about?: string) => {
        if (!quiet) {
          show({
            text,
            about,
            undoAfter: UNDO_AFTER_MS,
            undo: () => {
              toldUndone.current?.(key);
              undo();
            },
          });
        }
      };
      const marked = markedStory(edition, story);
      const dismissal = `dismissal ${JSON.stringify(marked)}`;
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
            const before = putsBackRead || state.read;
            await marks.dismiss(marked);
            onDismissed?.();
            const followed = follow.state.kind === 'followed' || follow.state.kind === 'waiting';
            say(
              dismissedText(story, followed),
              () => told(marks.putBack(marked, before)),
              dismissal,
            );
            return true;
          }
          case 'putBack':
            if (marked === null) {
              return false;
            }
            // Still read, and without a message: the state of its card says it. That of the dismissal
            // is no longer true.
            await marks.putBack(marked);
            takeBack(dismissal);
            return true;
          case 'keep': {
            const named = chosen ?? proposedArticle(story);
            if (named === null) {
              return false;
            }
            const { url } = named.article;
            await keep(url);
            const accepts = acceptsAi(named.article) === true;
            say(keptText(named.name, { accepts, offline }), () => void unkeep(url));
            return true;
          }
          case 'unkeep': {
            const url = kept?.named.article.url;
            if (url === undefined || !(await unkeep(url))) {
              return false;
            }
            say(doneTexts.unkept, () => told(keep(url)));
            return true;
          }
          case 'follow':
          case 'unfollow': {
            const follows = action.key === 'follow';
            const outcome = await (follows ? follow.follow() : follow.unfollow());
            const full = () => show({ text: followTexts.limit });
            if (outcome === 'limit') {
              full();
            }
            if (outcome !== 'kept') {
              return false;
            }
            // Found again at the touch: the server may have answered with that of the other iPhone.
            const find = followOf(edition, story);
            if (follows) {
              say(doneTexts.followed, () => told(stopOf(find)));
            } else {
              say(doneTexts.unfollowed, () =>
                told(resumeOf(find).then((room) => (room ? undefined : full()))),
              );
            }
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
      chosen,
      edition,
      follow,
      keep,
      kept,
      marks,
      offline,
      onDismissed,
      putsBackRead,
      resumeOf,
      show,
      state.read,
      stopOf,
      story,
      takeBack,
      unkeep,
    ],
  );

  return useMemo(
    () => ({ actions, run: (action, options) => run(action, options?.quiet ?? false) }),
    [actions, run],
  );
}
