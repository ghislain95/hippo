// The actions of the event in front, as its bar shows them (news-cards design D7, RG-122): each at its
// place, whatever its state. It arranges what `storyActions` gives and decides nothing by itself: what
// can be done to an event, and why it cannot, is said there, for its line too. Pure.
import { FOLLOW_ICON } from '@/features/follow/icon';
import { followTexts } from '@/features/follow/texts';
import type { IconName } from '@/ui/Icon';
import type { TextColorName } from '@/ui/theme/theme';

import { acceptsAi, proposedArticle } from './keep';
import type { EditionStory, NamedArticle } from './stories';
import { actionTexts, type StoryAction, type StoryActionKey } from './storyActions';
import { controlLabel, keepTexts, offerText, storyTexts } from './texts';

type Look = { word: string; icon: IconName; colour: TextColorName };

/** The places of the bar, in order: how each is to do, then done, always by more than a colour. */
const PLACES = {
  keep: {
    toDo: { word: keepTexts.keep, icon: 'bookmark', colour: 'text' },
    done: { word: keepTexts.kept, icon: 'bookmark.fill', colour: 'success' },
  },
  follow: {
    toDo: { word: followTexts.follow, icon: FOLLOW_ICON, colour: 'text' },
    done: {
      word: followTexts.followed,
      icon: 'point.topleft.down.curvedto.point.bottomright.up.fill',
      colour: 'accent',
    },
  },
  dismiss: {
    toDo: { word: storyTexts.dismiss, icon: 'eye.slash', colour: 'text' },
    done: { word: storyTexts.dismissed, icon: 'eye.slash.fill', colour: 'text' },
  },
  unread: {
    toDo: { word: actionTexts.unreadWord, icon: 'envelope.badge', colour: 'text' },
    done: { word: actionTexts.unreadWord, icon: 'envelope.badge.fill', colour: 'accent' },
  },
} as const satisfies Record<string, { toDo: Look; done: Look }>;

export type CardPlace = keyof typeof PLACES;

const ORDER = ['keep', 'follow', 'dismiss', 'unread'] as const satisfies readonly CardPlace[];

/** Where each action is, and whether it undoes what the place then shows as done. */
const AT: Record<StoryActionKey, { place: CardPlace; undoes: boolean }> = {
  keep: { place: 'keep', undoes: false },
  unkeep: { place: 'keep', undoes: true },
  follow: { place: 'follow', undoes: false },
  unfollow: { place: 'follow', undoes: true },
  dismiss: { place: 'dismiss', undoes: false },
  putBack: { place: 'dismiss', undoes: true },
  unread: { place: 'unread', undoes: false },
  read: { place: 'unread', undoes: true },
};

export type CardAction = Look & {
  place: CardPlace;
  /** What a touch does, or says it cannot; null while it does nothing. */
  action: StoryAction | null;
  done: boolean;
  /** What VoiceOver reads: its word, whole, and the event. */
  label: string;
  /** What it says next: what a touch does, or why it cannot; none while a touch does nothing. */
  hint: string | undefined;
};

type Card = {
  story: EditionStory;
  /** The medium chosen in « Autre média », that « Garder » keeps; the one proposed without it. */
  chosen?: NamedArticle | null;
  /**
   * Its card has stopped in front (D5). Until then the event is unread because nobody has read it, and
   * stopping will read it: « Non lue » neither shows as done nor answers.
   */
  stopped: boolean;
};

/** The places of the bar for an event; one that an older server does not give is absent. */
export function cardActions(
  actions: readonly StoryAction[],
  { story, chosen = null, stopped }: Card,
): CardAction[] {
  const named = chosen ?? proposedArticle(story);
  return ORDER.flatMap((place) => {
    const action = actions.find(({ key }) => AT[key].place === place);
    if (action === undefined || (action.key === 'keep' && isUntold(story))) {
      return [];
    }
    const waits = place === 'unread' && !stopped;
    const done = AT[action.key].undoes && !waits;
    const look = PLACES[place][done ? 'done' : 'toDo'];
    const asLink = action.key === 'keep' && named !== null && acceptsAi(named.article) !== true;
    return [
      {
        ...look,
        colour: action.reason !== null && !done ? 'textMuted' : look.colour,
        place,
        action: waits ? null : action,
        done,
        label: controlLabel(asLink ? keepTexts.keepLink : look.word, story),
        hint: waits ? undefined : (action.reason ?? hintOf(action, named)),
      },
    ];
  });
}

/** An older server does not tell who refuses the AI: nothing there can be kept (RG-125). */
const isUntold = ({ articles }: EditionStory) =>
  articles.every((article) => acceptsAi(article) === null);

/** What a touch does. */
function hintOf({ key, title }: StoryAction, named: NamedArticle | null): string {
  switch (key) {
    case 'keep':
      return named === null ? title : offerText(named.name, acceptsAi(named.article) === true);
    case 'follow':
      return followTexts.followHint;
    case 'dismiss':
      return storyTexts.dismissHint;
    default:
      return title;
  }
}
