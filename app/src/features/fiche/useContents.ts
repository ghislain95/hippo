import { useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import type { FicheEntry } from '@/features/offline/queries';
import { useTheme } from '@/ui/theme/useTheme';
import { focusLater } from '@/ui/useFocusWhen';

import type { Anchors } from './Anchor';
import { BACK, contentsOf, hereOf, MIN_SECTIONS, offsetOf, TOP, yOf } from './contents';
import { onChoice, type ContentsChoice } from './contentsChoice';
import { contentsHref } from './ContentsSheet';
import { useLinksOf } from './useLinkRemoval';
import type { ReadingPosition } from './useReadingPosition';

export type FicheContents = {
  /** How many sections the « Sommaire » lists; null for a fiche that has none (RG-149). */
  count: number | null;
  open: () => void;
  /** After a layout: a part chosen before it was laid out is gone to now. */
  serve: () => void;
  /** The user scrolls: a part still waited for is forgotten. */
  forget: () => void;
};

const NOTHING = { sections: [], below: [] };

/**
 * The « Sommaire » seen from the fiche (RG-149, fiche-redesign design D1, D5): opens its sheet with
 * where the reader is, and takes the fiche to the line pressed once the sheet is closed. Going there
 * is not reading: `position` keeps the place that was read.
 */
export function useContents(
  itemId: string,
  entry: FicheEntry | null,
  position: Pick<ReadingPosition, 'frame' | 'jump' | 'comeBack' | 'placeLeft'>,
  anchors: Anchors,
  openSheet: (href: Href) => void,
): FicheContents {
  const theme = useTheme();
  /** What stays above a title gone to: the progress bar and a little air. */
  const above = theme.sizes.thinBar + theme.spacing.sm;
  const item = entry?.item ?? null;
  const linked = useLinksOf(entry).length > 0;
  const { sections, below } = useMemo(
    () => (item === null ? NOTHING : contentsOf(item, linked)),
    [item, linked],
  );
  const keys = useMemo(() => [...sections, ...below].map(({ key }) => key), [sections, below]);
  const on = item?.analyzed_at ?? null;
  const latest = useRef({ keys, on });
  useEffect(() => {
    latest.current = { keys, on };
  }, [keys, on]);
  const { frame, jump, comeBack, placeLeft } = position;

  /** This fiche opened the sheet: the same item may be open in the other tab. */
  const asked = useRef(false);
  const chosen = useRef<ContentsChoice | null>(null);
  /** The part chosen, not laid out yet. */
  const waiting = useRef<string | null>(null);
  const focusing = useRef<() => void>(() => undefined);

  const serve = useCallback(() => {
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
  }, [frame, jump, anchors, above]);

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
    openSheet(
      contentsHref(itemId, {
        on,
        at: hereOf(keys, anchors.places(), frame(), above),
        back: placeLeft(),
      }),
    );
  };
  const forget = useCallback(() => {
    waiting.current = null;
  }, []);

  return { count: sections.length >= MIN_SECTIONS ? sections.length : null, open, serve, forget };
}
