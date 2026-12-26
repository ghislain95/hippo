import { useState } from 'react';

import { stateOf, type ShownEdition } from '@/features/offline/useEditions';
import type { KeptPages } from '@/features/offline/useKept';

import { cardActions, type CardAction } from './cardActions';
import { chosenArticle } from './keep';
import type { EditionStory, NamedArticle } from './stories';
import { useActing, type Acting } from './useActing';
import { useStoryActions, type StoryActions } from './useStoryActions';

type Options = {
  shown: ShownEdition;
  /** The pages of the edition in the library; null until they are known. */
  pages: KeptPages | null;
  /** The event the bar is for, one of the edition, and what names it (`storyKey`). */
  story: EditionStory;
  storyKey: string;
  /** Its card has stopped in front. */
  stopped: boolean;
  /** The next card is on its way, after « Pas pour moi ». */
  waits: boolean;
  /** « Pas pour moi » was done to it, while it is still in front. */
  onDismissed: () => void;
  /** « Annuler » was touched in the message of an action done to this event. */
  onUndone: (key: string) => void;
};

/** What the card of an event tells beside what the copy says of it. */
type Told = {
  /** The medium chosen in « Autre média »; null for the one proposed. */
  chosen: NamedArticle | null;
  /** « Suivre » was touched while it could not follow. */
  asked: boolean;
};

/**
 * What the bar does to the event it is for, and what was chosen or asked for each event until the screen
 * is left (news-cards design D7): not held by the cards, three of which only are drawn.
 */
export function useCardBar({
  shown: { edition, states },
  pages,
  story,
  storyKey,
  stopped,
  waits,
  onDismissed,
  onUndone,
}: Options): {
  actions: CardAction[];
  acting: Acting;
  toldOf: (story: EditionStory, key: string) => Told;
  choose: (key: string, named: NamedArticle) => void;
} {
  /** The address of the medium chosen, by event: a sync gives other objects for the same article. */
  const [media, setMedia] = useState<ReadonlyMap<string, string>>(new Map());
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const chosen = chosenArticle(story, media.get(storyKey));
  const { actions, run } = useStoryActions({
    story,
    edition,
    state: stateOf(states, story),
    pages,
    chosen,
    // « Annuler » brings its card back in front, which reads it.
    putsBackRead: true,
    onUndone,
  });
  const does: StoryActions['run'] = (action, options) => {
    if (action.key === 'follow' && action.reason !== null) {
      setAsked((before) => new Set(before).add(storyKey));
    }
    return run(action, options);
  };

  return {
    actions: cardActions(actions, { story, chosen, stopped }),
    acting: useActing({ storyKey, run: does, waits, onDismissed }),
    toldOf: (one, key) => ({
      chosen: chosenArticle(one, media.get(key)),
      asked: asked.has(key),
    }),
    choose: (key, named) => setMedia((before) => new Map(before).set(key, named.article.url)),
  };
}
