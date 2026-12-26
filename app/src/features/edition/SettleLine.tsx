import { useCallback, useEffect, useRef, useState } from 'react';
import type { ViewInstance } from 'react-native';

import { LandingWatch } from '@/ui/motion/LandingWatch';
import { movements } from '@/ui/motion/movements';
import { useStackNavigation } from '@/ui/stackNavigation';

import { useOpenCards } from './cardInFront';
import type { Lines } from './lines';

type Props = {
  /** The edition of the list: its cards alone are waited for. */
  madeAt: string;
  lines: Lines;
  reducedMotion: boolean;
};

/**
 * Settles the line of the event read last once the cards that grew from a line are back, and gives it the
 * focus of VoiceOver (news-cards design D10): what `Landing` does for one card, here once for the list.
 * Nothing after a push, on the last card, or for an event that has no line, dismissed. A leaf: only the line
 * that settles is drawn again.
 */
export function SettleLine({ madeAt, lines, reducedMotion }: Props) {
  /** Which touch grew the cards; 0 without any. */
  const touch = useOpenCards(madeAt, (cards) => cards?.grew ?? 0);
  const front = useOpenCards(madeAt, (cards) => cards?.front);
  const stopped = useOpenCards(madeAt, (cards) => cards?.stopped);
  /** The last of these touches whose cards covered the page. */
  const [covered, setCovered] = useState(0);
  /** The last of these touches whose cards are back, or never will be. */
  const [over, setOver] = useState(0);
  const [landed, setLanded] = useState<{ touch: number; key: string } | null>(null);
  // Another touch puts it at rest: a screen grows from it.
  const settles = landed !== null && (touch === 0 || touch === landed.touch) ? landed.key : null;

  /** Kept: the list may forget its cards just before they are said to be back. */
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (front !== undefined) {
      last.current = front;
    }
  }, [front]);
  const button = useRef<ViewInstance | null>(null);
  const onLanded = useCallback(() => {
    const key = last.current;
    button.current = key === null ? null : (lines.of(key)?.button.current ?? null);
    setLanded(key === null ? null : { touch, key });
  }, [lines, touch]);
  const onOver = useCallback(() => setOver(touch), [touch]);

  const navigation = useStackNavigation();
  useEffect(
    () =>
      navigation.addListener('transitionEnd', ({ data }) => {
        if (data.closing) {
          setCovered(touch);
        }
      }),
    [navigation, touch],
  );
  // Under the cards alone, and until others cover the page: React Native takes the native view of a line
  // out and puts it back to raise it, which would cut a touch that has begun on it, or the zoom.
  const covers = touch !== 0 && touch === covered;
  useEffect(() => {
    if (covers) {
      lines.raise(front ?? null);
    }
    // `stopped`: a line that was folded is drawn by then.
  }, [covers, front, lines, stopped]);

  useEffect(() => {
    if (settles === null) {
      return;
    }
    const line = lines.of(settles);
    line?.settle(true);
    const rest = setTimeout(() => setLanded(null), movements.ring.duration);
    return () => {
      clearTimeout(rest);
      line?.settle(false);
    };
  }, [lines, settles]);

  return touch === 0 || touch === over || reducedMotion ? null : (
    <LandingWatch key={touch} card={button} onLanded={onLanded} onOver={onOver} />
  );
}
