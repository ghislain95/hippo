import { useEffect, useRef } from 'react';

import { useStackNavigation } from '@/ui/stackNavigation';

import { listDrawn, listIsBack, useOpenCards } from './cardInFront';

/** The longest the cards that are gone hold what they grew from (ms): iOS may never tell. */
const LONGEST_MS = 1_500;

/**
 * For the page of an edition: forgets its cards once the page is back, as iOS tells it, or as it goes. Not
 * as soon as they are gone for the app: closed by a button, iOS asks after that for the line they grew from,
 * and would take the card of another event into it (news-cards design D10). Without an edition yet, nothing.
 */
export function useListIsBack(madeAt: string | undefined): void {
  const navigation = useStackNavigation();
  const left = useOpenCards(madeAt, (cards) => cards?.left ?? false);
  /** Whether the page shows, the last that iOS told of it. */
  const shows = useRef(false);
  useEffect(() => (madeAt === undefined ? undefined : listDrawn(madeAt)), [madeAt]);
  useEffect(() => {
    if (madeAt === undefined) {
      return;
    }
    const stops = [
      navigation.addListener('transitionStart', ({ data }) => {
        if (data.closing) {
          shows.current = false;
        }
      }),
      navigation.addListener('transitionEnd', ({ data }) => {
        shows.current = !data.closing;
        if (!data.closing) {
          listIsBack(madeAt);
        }
      }),
    ];
    return () => stops.forEach((stop) => stop());
  }, [madeAt, navigation]);
  useEffect(() => {
    if (!left || madeAt === undefined) {
      return;
    }
    if (shows.current) {
      // A finger closed them: iOS told both at once.
      listIsBack(madeAt);
      return;
    }
    const longest = setTimeout(() => listIsBack(madeAt), LONGEST_MS);
    return () => clearTimeout(longest);
  }, [left, madeAt]);
}
