import { useEffect, useRef, type RefObject } from 'react';
import type { TextInstance } from 'react-native';

import type { Bring } from '@/ui/useBring';
import { useStillWhileOpening } from '@/ui/useStillWhileOpening';

import { useOpenCards } from './cardInFront';
import type { Lines } from './lines';

type Props = {
  /** The edition of the list: its cards alone are followed. */
  madeAt: string;
  lines: Lines;
  /** What its end says. */
  end: RefObject<TextInstance | null>;
  bring: Bring;
};

/**
 * Brings the list of an edition, under its open cards, to the line of each one they stop at (RG-122,
 * news-cards design D10), once they cover it: the one touched where it was on the screen, which keeps its
 * place at the opening; the last card at the end. An event that has no line, dismissed, moves nothing. A
 * leaf, which draws nothing: a stop draws no line again.
 */
export function FollowCards({ madeAt, lines, end, bring }: Props): null {
  /** Not set without cards of this edition; null at the last one. */
  const stopped = useStillWhileOpening(useOpenCards(madeAt, (cards) => cards?.stopped));
  const touched = useOpenCards(madeAt, (cards) => cards?.touched);
  const before = useRef<typeof stopped>(undefined);
  useEffect(() => {
    const was = before.current;
    before.current = stopped;
    if (stopped === undefined || stopped === was) {
      return;
    }
    const top = touched?.key === stopped ? touched?.top : undefined;
    if (was === undefined && top !== undefined) {
      return;
    }
    const view = stopped === null ? end.current : lines.of(stopped)?.place.current;
    if (view != null) {
      bring(view, top);
    }
  }, [bring, end, lines, stopped, touched]);
  return null;
}
