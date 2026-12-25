import { useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useTheme } from '@/ui/theme/useTheme';
import { focusLater } from '@/ui/useFocusWhen';

import type { Anchors } from './Anchor';
import { BACK, hereOf, offsetOf, TOP, yOf, type Contents } from './contents';
import { onChoice, type ContentsChoice } from './contentsChoice';
import { contentsHref } from './ContentsSheet';
import { createLive, type Live } from './live';
import type { ReadingPosition } from './useReadingPosition';

export type FicheContents = {
  /** The key of the last title that reached the top, null before the first. */
  here: Live<string | null>;
  open: () => void;
  /**
   * After a scroll, or a layout: the part reached is told if it changed. Not on the way where the app
   * takes the fiche: a jump over ten sections would tell them all.
   */
  track: () => void;
  /** After a layout: a part chosen before it was laid out is gone to now. */
  serve: () => void;
  /** The user scrolls: a part still waited for is forgotten. */
  forget: () => void;
};

/** What the « Sommaire » of the fiche shown lists, and the analysis it is of. */
type Listed = { contents: Contents | null; on: string | null };

const NOTHING = { sections: [], below: [] };

/**
 * The « Sommaire » seen from the fiche (RG-149, fiche-redesign design D1, D5): opens its sheet with
 * where the reader is, and takes the fiche to the line pressed once the sheet is closed. Going there
 * is not reading: `position` keeps the place that was read.
 */
export function useContents(
  itemId: string,
  { contents, on }: Listed,
  position: Pick<ReadingPosition, 'frame' | 'jump' | 'comeBack' | 'placeLeft' | 'onItsWay'>,
  anchors: Anchors,
  openSheet: (href: Href) => void,
): FicheContents {
  const theme = useTheme();
  /** What stays above a title gone to: a little air. */
  const above = theme.spacing.sm;
  const { sections, below } = contents ?? NOTHING;
  const keys = useMemo(() => [...sections, ...below].map(({ key }) => key), [sections, below]);
  const { frame, jump, comeBack, placeLeft, onItsWay } = position;
  const latest = useRef({ keys, on });
  const [here] = useState(() => createLive<string | null>(null));
  const reached = useCallback(
    () => hereOf(latest.current.keys, anchors.places(), frame(), above),
    [anchors, frame, above],
  );
  const track = useCallback(() => {
    if (!onItsWay()) {
      here.set(reached());
    }
  }, [onItsWay, here, reached]);
  useEffect(() => {
    latest.current = { keys, on };
    track();
  }, [keys, on, track]);

  /** This fiche opened the sheet: the same item may be open in the other tab. */
  const asked = useRef(false);
  const chosen = useRef<ContentsChoice | null>(null);
  /** The part chosen, not laid out yet. */
  const waiting = useRef<string | null>(null);
  const focusing = useRef<() => void>(() => undefined);

  const serve = useCallback(() => {
    track();
    const key = waiting.current;
    if (key === null) {
      return;
    }
    const now = frame();
    const y = key === TOP ? -Infinity : yOf(key, anchors.placeOf(key), now);
    if (y === null || now.height === null) {
      return;
    }
    waiting.current = null;
    jump(offsetOf(y, now, above));
    focusing.current();
    focusing.current = focusLater(() => anchors.titleOf(key));
  }, [track, frame, jump, anchors, above]);

  useEffect(() => anchors.onPlaced(serve), [anchors, serve]);
  // Analysed again (RG-62): the section waited for was one of the fiche before.
  useEffect(
    () => () => {
      waiting.current = null;
    },
    [on],
  );
  useEffect(() => () => focusing.current(), []);
  useEffect(
    () =>
      onChoice((choice) => {
        if (asked.current && choice.itemId === itemId) {
          chosen.current = choice;
        }
      }),
    [itemId],
  );

  // Once the sheet is closed: the fiche is the screen shown again.
  useFocusEffect(
    useCallback(() => {
      const choice = chosen.current;
      asked.current = false;
      chosen.current = null;
      if (choice !== null && choice.on === latest.current.on) {
        if (choice.key === BACK) {
          comeBack();
        } else if (choice.key === TOP || latest.current.keys.includes(choice.key)) {
          waiting.current = choice.key;
          serve();
        }
      }
    }, [comeBack, serve]),
  );

  const open = () => {
    asked.current = true;
    openSheet(contentsHref(itemId, { on, at: reached(), back: placeLeft() }));
  };
  const forget = useCallback(() => {
    waiting.current = null;
  }, []);

  return { here, open, track, serve, forget };
}
