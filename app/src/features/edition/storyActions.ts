// What can be done to an event of an edition (edition-redesign design D9, RG-134): one list, which
// the swipes, the long-press menu and VoiceOver all read; each action named for what the event is,
// and, when it cannot be done, why. Pure.
import type { EditionGestureAction } from '@/features/offline/useGestures';
import type { StoryState } from '@/features/offline/useEditions';
import { FOLLOW_ICON } from '@/features/follow/icon';
import { followTexts } from '@/features/follow/texts';
import type { FollowState } from '@/features/follow/view';
import type { SwipeAction } from '@/ui/SwipeRow';

import { acceptsAi, isKeptHere, proposedArticle, type Kept } from './keep';
import type { EditionStory } from './stories';
import { keepTexts } from './texts';

/** What a swipe can be set to, but `none`. */
export type Gesture = Exclude<EditionGestureAction, 'none'>;

export type StoryActionKey =
  'read' | 'unread' | 'keep' | 'unkeep' | 'follow' | 'unfollow' | 'dismiss';

/** Its word, icon and colour show under the line while it is swiped; « Pas pour moi » leaves. */
export type StoryAction = SwipeAction & {
  key: StoryActionKey;
  /** The setting of a side that does it. */
  gesture: Gesture;
  /** In the menu and among the actions of VoiceOver. */
  title: string;
  colour: 'accent' | 'success' | 'textMuted';
  /** Why it cannot be done; null when it can. */
  reason: string | null;
  /**
   * It can be done once what is on its way is answered: « Ne plus garder » while the capture of the
   * article is being sent, or its item is not yet in the copy (`KeptLine` offers « Annuler » then).
   */
  later?: boolean;
};

export type ActionInput = {
  story: EditionStory;
  /** It has an identifier: it can be marked read, unread or dismissed (D1). */
  markable: boolean;
  state: StoryState;
  /** Its article in the library, or about to be (`keptOf`). */
  kept: Kept | null;
  /** « Annuler » of the keeping would be offered (`keptView`): nothing would be lost (RG-125). */
  canUndoKeep: boolean;
  /** No network: an item already sent cannot be deleted (RG-102). */
  offline: boolean;
  follow: FollowState;
};

export const actionTexts = {
  read: 'Marquer lue',
  unread: 'Marquer non lue',
  readWord: 'Lue',
  unreadWord: 'Non lue',
  keep: keepTexts.keep,
  unkeep: 'Ne plus garder',
  follow: followTexts.follow,
  unfollow: followTexts.unfollow,
  dismiss: 'Pas pour moi',
  open: 'Ouvrir',
  /** The reasons of an action that cannot be done (RG-125, RG-128, RG-134). */
  alreadyThere: 'Déjà dans ta bibliothèque.',
  nothingToUndo: "Rien à annuler ici\u00a0: supprime l'élément depuis sa fiche.",
  nothingToKeep: 'Rien à garder dans cet événement.',
} as const;

/**
 * The actions of an event, in the order of the menu (RG-134): read or unread, keep or unkeep,
 * follow or unfollow, « Pas pour moi ». An event without identifier (an older server) is neither
 * marked nor dismissed; a server without follows offers no follow.
 */
export function storyActions(input: ActionInput): StoryAction[] {
  const { markable, state } = input;
  return [
    markable ? readAction(state.read) : null,
    keepAction(input),
    followAction(input.follow),
    markable ? dismissAction : null,
  ].filter((action) => action !== null);
}

/** The action a side set to `gesture` does; null for `none`, or when the event does not offer it. */
export function actionFor(
  actions: readonly StoryAction[],
  gesture: EditionGestureAction,
): StoryAction | null {
  return gesture === 'none' ? null : (actions.find((action) => action.gesture === gesture) ?? null);
}

function readAction(read: boolean): StoryAction {
  return read
    ? {
        key: 'unread',
        gesture: 'read',
        title: actionTexts.unread,
        word: actionTexts.unreadWord,
        icon: 'envelope.badge',
        colour: 'accent',
        leaves: false,
        reason: null,
      }
    : {
        key: 'read',
        gesture: 'read',
        title: actionTexts.read,
        word: actionTexts.readWord,
        icon: 'envelope.open',
        colour: 'accent',
        leaves: false,
        reason: null,
      };
}

function keepAction({ story, kept, canUndoKeep, offline }: ActionInput): StoryAction {
  const keep: StoryAction = {
    key: 'keep',
    gesture: 'keep',
    title: actionTexts.keep,
    word: actionTexts.keep,
    icon: 'bookmark',
    colour: 'success',
    leaves: false,
    reason: proposedArticle(story) === null ? actionTexts.nothingToKeep : null,
  };
  if (kept === null) {
    return keep;
  }
  if (!isKeptHere(kept)) {
    // Captured otherwise: never kept twice (RG-04).
    return { ...keep, reason: actionTexts.alreadyThere };
  }
  const { item, capture } = kept.page;
  const unkeep: StoryAction = {
    key: 'unkeep',
    gesture: 'keep',
    title: actionTexts.unkeep,
    word: actionTexts.unkeep,
    icon: 'bookmark.slash',
    colour: 'success',
    leaves: false,
    reason: null,
  };
  if (canUndoKeep) {
    return unkeep;
  }
  if (item !== null && !item.undoable) {
    return { ...unkeep, reason: actionTexts.nothingToUndo };
  }
  // On its way (`keptView`): the capture is being sent, or its item has not reached the copy yet.
  if (capture?.state === 'sending' || (item === null && capture?.state === 'accepted')) {
    return { ...unkeep, later: true };
  }
  return { ...unkeep, reason: offline ? keepTexts.unreached : actionTexts.nothingToUndo };
}

function followAction(follow: FollowState): StoryAction | null {
  const base = {
    gesture: 'follow',
    icon: FOLLOW_ICON,
    colour: 'accent',
    leaves: false,
  } as const;
  switch (follow.kind) {
    case 'none':
      return null;
    case 'followed':
    case 'waiting':
      return {
        ...base,
        key: 'unfollow',
        title: actionTexts.unfollow,
        word: actionTexts.unfollow,
        reason: null,
      };
    case 'refused':
    case 'limit':
    case 'notFollowed':
      return {
        ...base,
        key: 'follow',
        title: actionTexts.follow,
        word: actionTexts.follow,
        reason:
          follow.kind === 'refused'
            ? followTexts.refused
            : follow.kind === 'limit'
              ? followTexts.limit
              : null,
      };
  }
}

const dismissAction: StoryAction = {
  key: 'dismiss',
  gesture: 'dismiss',
  title: actionTexts.dismiss,
  word: actionTexts.dismiss,
  icon: 'eye.slash',
  colour: 'textMuted',
  // The event leaves its card (RG-134): the line slides out first.
  leaves: true,
  reason: null,
};

/** What an action that was done says (edition-gestures, « Each action says what it did »). */
export const doneTexts = {
  read: 'Lue.',
  unread: 'Non lue.',
  keptHere: 'Gardée sur cet iPhone\u00a0: partira au retour du réseau.',
  unkept: 'Plus gardée.',
  followed: 'Suivie.',
  unfollowed: 'Plus suivie.',
  dismissed: 'Écartée.',
  dismissedWeighs: 'Écartée. Les prochaines éditions en tiendront compte.',
} as const;

/**
 * What a dismissal says (RG-133, dismiss-learns design D8): that it weighs on the next editions,
 * unless the event is followed (a next step, or `followed`: its follow state says so) or every
 * article refuses the AI, which cannot weigh. A site that refuses the AI later is not known here.
 */
export function dismissedText(story: EditionStory, followed: boolean): string {
  const refused = story.articles.every((article) => acceptsAi(article) === false);
  return followed || story.follow !== null || refused
    ? doneTexts.dismissed
    : doneTexts.dismissedWeighs;
}

/** « Gardée : La Dune, fiche la nuit prochaine. », « Gardée : Le Cap, sans fiche. » */
export const keptText = (name: string, accepts: boolean) =>
  `Gardée\u00a0: ${name}, ${accepts ? 'fiche la nuit prochaine' : 'sans fiche'}.`;
