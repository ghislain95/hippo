import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';

import { UNDO_AFTER_MS, useToast, useToastBack } from '@/ui/Toast';

import type { Done } from './cardSteps';
import { doneTexts } from './texts';

/** What the messages with « Annuler » are about: whatever is done to a card next makes them false. */
const ABOUT = 'review-later';

type Deck = {
  /** The last thing done to a card, another object each time. */
  last: Done | null;
  /** The last page is shown: it says itself that a card was laid aside. */
  ended: boolean;
  /** The cards are what the screen shows, not the list. */
  onCards: boolean;
  /** Undoes the last thing done. */
  onBack: () => void;
};

/**
 * Says what was done to a card when nothing else does (RG-148, review-later design D8). « Annuler » is what
 * « Précédente » does: the message leaves with the next gesture, so that it never undoes another one, and
 * with the cards, for another screen or the list: nobody would see what it undoes.
 */
export function useDeckMessages({ last, ended, onCards, onBack }: Deck): void {
  const show = useToast();
  const takeBack = useToastBack();
  const say = useEffectEvent(({ kind }: Done) => {
    takeBack(ABOUT);
    if (kind === 'asked') {
      show({ text: doneTexts.asked });
    } else if (kind === 'later' || (kind === 'aside' && !ended)) {
      show({ text: doneTexts[kind], about: ABOUT, undo: onBack, undoAfter: UNDO_AFTER_MS });
    }
  });
  useEffect(() => {
    if (last !== null) {
      say(last);
    }
  }, [last]);
  const seen = useIsFocused() && onCards;
  useEffect(() => (seen ? () => takeBack(ABOUT) : undefined), [seen, takeBack]);
}
