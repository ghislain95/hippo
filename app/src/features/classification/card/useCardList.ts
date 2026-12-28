import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  Keyboard,
  useWindowDimensions,
  type FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewInstance,
} from 'react-native';

import type { WayMade } from '@/ui/motion/MakesWay';
import { leftAt, movements } from '@/ui/motion/movements';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';
import { useRevealFocused } from '@/ui/useRevealFocused';

import type { ShownCategory } from '../tree/shownRows';
import { cardRows, slidesOf, type CardRow } from './cardRows';
import type { CardTab } from './cardState';
import { moveToShow } from './moveToShow';
import type { OnChoose } from './PlaceRow';

type Props = {
  list: RefObject<FlatList<CardRow> | null>;
  places: readonly ShownCategory[];
  /** The rows shown, of these places or of what is looked for. */
  rows: readonly CardRow[];
  searches: boolean;
  tab: CardTab;
  /** All of the card scrolls: nothing is laid over the top of the list. */
  scrolls: boolean;
  /** It opens where the category is. */
  opensOnSelf: boolean;
  /** What covers the bottom of the list, in points. */
  coveredBottom: number;
  /** The notice over it, which leaves while its field is typed in. */
  noticeHeight: number;
  onPlace: (parentId: number | null) => void;
  onSearches: (searches: boolean) => void;
  /** One of the places found was chosen. */
  onChosen: () => void;
};

/**
 * How the list of the card moves (category-card design D3): it opens where the category is and goes back
 * there after a search, at once; after a touch the rows slide, and the list goes just far enough for the
 * category to be seen under its new place. Its field typed in, it goes to the top of what is seen, over the
 * header (`CardPanel`).
 */
export function useCardList(props: Props) {
  const { list, rows, tab, scrolls, opensOnSelf, coveredBottom } = props;
  const { spacing } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const barHeight = useHeaderHeight();
  const reducedMotion = useReducedMotion();
  /** What is first in the list: it tells how far the list has gone. */
  const top = useRef<ViewInstance>(null);
  const heights = useRef(new Map<string, number>());
  const field = useRef<ViewInstance>(null);
  const listHeight = useRef(0);
  const offset = useRef(0);
  const [ways, setWays] = useState<ReadonlyMap<string, WayMade>>(new Map());
  /** How high the surface under the rows is while they slide, in points; null at rest. */
  const [ground, setGround] = useState<number | null>(null);
  /** The last way of each row, and when it began: another touch may come before its end. */
  const begun = useRef(new Map<string, { from: number; at: number }>());
  /** The way of the whole list among the tabs, as its field is typed in or left. */
  const [way, setWay] = useState<WayMade | null>(null);
  /** Where all scrolls: the offset that puts the field at the top, and the height that allows it. */
  const [pinned, setPinned] = useState<{ offset: number; minHeight: number } | null>(null);
  /** A place found was chosen: the list goes to it again once the header is back. */
  const settles = useRef(false);
  /** The list has yet to go where the category is: it waits for its rows to be laid out. */
  const aims = useRef(opensOnSelf && tab === 'place');

  // Read when a row is touched: what touches it stays the same, and the rows are not drawn again.
  const latest = useRef({ ...props, barHeight, reducedMotion, windowHeight });
  useEffect(() => {
    latest.current = { ...props, barHeight, reducedMotion, windowHeight };
  });

  /** Answers as a scroll view: the field typed in is brought over the keyboard when all scrolls. */
  const scroll = useMemo(
    () => ({
      get current() {
        const shown = list.current;
        // Its own field has its place.
        return shown === null || !scrolls || pinned !== null
          ? null
          : {
              getNativeScrollRef: () => shown.getNativeScrollRef(),
              scrollTo: ({ y, animated }: { y: number; animated: boolean }) =>
                shown.scrollToOffset({ offset: y, animated }),
            };
      },
    }),
    [list, pinned, scrolls],
  );
  const reveal = useRevealFocused(scroll, top);

  const goToSelf = useCallback(() => {
    const index = rows.findIndex(({ kind }) => kind === 'self');
    if (!aims.current || tab !== 'place') {
      return;
    }
    // Unless `onScrollToIndexFailed` says that its row has no place yet. It may have none at all: the first
    // place touched is then right there.
    aims.current = false;
    if (index === -1) {
      return;
    }
    // In the middle of what is seen of the list.
    const seen = (listHeight.current - coveredBottom) / 2;
    const viewPosition = listHeight.current === 0 ? 0 : seen / listHeight.current;
    list.current?.scrollToIndex({ index, viewPosition, animated: false });
  }, [coveredBottom, list, rows, tab]);

  // Another tab starts at its top, or where the category is. All of the card scrolls: it stays.
  const shownTab = useRef(tab);
  useEffect(() => {
    if (shownTab.current === tab) {
      return;
    }
    shownTab.current = tab;
    if (!scrolls) {
      aims.current = tab === 'place';
      list.current?.scrollToOffset({ offset: 0, animated: false });
    }
  }, [list, scrolls, tab]);

  const choose: OnChoose = useCallback(
    (parentId, touched) => {
      const now = latest.current;
      if (now.searches) {
        // The whole tree comes back: the list goes where the category is once it is laid out.
        aims.current = true;
        settles.current = true;
        setWays(new Map());
        now.onChosen();
        Keyboard.dismiss();
      } else {
        const keysOf = (shown: readonly CardRow[]) => shown.map(({ key }) => key);
        const before = keysOf(now.rows);
        const heightOf = (key: string) => heights.current.get(key);
        const after = keysOf(cardRows(now.places, parentId, ''));
        const at = Date.now();
        // What is left of a way that has not ended yet is part of the next one.
        const leftOf = (key: string) => {
          const last = begun.current.get(key);
          const pace = key === 'self' ? 'sheet' : 'makeWay';
          return last === undefined ? 0 : last.from * leftAt(pace, at - last.at);
        };
        const most = now.windowHeight;
        const slides = [...slidesOf(before, after, heightOf, most)].map(
          ([key, from]) => [key, Math.max(-most, Math.min(most, from + leftOf(key)))] as const,
        );
        for (const [key, from] of slides) {
          begun.current.set(key, { from, at });
        }
        // With reduced motion, `MakesWay` moves nothing.
        setWays(new Map(slides.map(([key, from]) => [key, { from }])));
        if (slides.length > 0 && !now.reducedMotion) {
          // One never laid out counts for the lowest: the surface never goes past the last row.
          const known = before.flatMap((key) => heightOf(key) ?? []);
          const lowest = known.length === 0 ? 0 : Math.min(...known);
          setGround(before.reduce((sum, key) => sum + (heightOf(key) ?? lowest), 0));
        }
        const [frame, first, row] = [
          now.list.current?.getNativeScrollRef()?.getBoundingClientRect(),
          top.current?.getBoundingClientRect(),
          touched?.getBoundingClientRect(),
        ];
        const self = before.indexOf('self');
        const isSame = self > 0 && before[self - 1] === String(parentId ?? 'first');
        if (frame && first && row && !isSame) {
          const further = moveToShow({
            row,
            self: {
              height: heightOf('self') ?? row.height,
              wasAbove: self !== -1 && self < before.indexOf(String(parentId ?? 'first')),
            },
            top: frame.y + (now.scrolls ? now.barHeight : 0),
            bottom: frame.y + frame.height - now.coveredBottom,
            gap: spacing.sm,
          });
          if (further !== 0) {
            now.list.current?.scrollToOffset({
              offset: Math.max(0, frame.y - first.y + further),
              animated: !now.reducedMotion,
            });
          }
        }
      }
      now.onPlace(parentId);
    },
    [spacing.sm],
  );

  /** Its field is typed in, or no longer. */
  const focus = useCallback(
    (focused: boolean) => {
      const now = latest.current;
      if (now.scrolls) {
        const [first, shown] = [top.current, field.current].map((view) =>
          view?.getBoundingClientRect(),
        );
        const y = focused && first && shown ? shown.y - first.y - now.barHeight - spacing.sm : null;
        setPinned(
          y === null ? null : { offset: Math.max(0, y), minHeight: y + listHeight.current },
        );
      } else {
        const from = focused ? now.noticeHeight - offset.current : -now.noticeHeight;
        setWay(from === 0 ? null : { from });
        if (focused && offset.current > 0) {
          now.list.current?.scrollToOffset({ offset: 0, animated: false });
        }
      }
      aims.current = !focused && settles.current;
      settles.current = false;
      now.onSearches(focused);
    },
    [spacing.sm],
  );

  // Gone once all are in their places; another touch before then keeps it as long as its own slide.
  useEffect(() => {
    if (ground === null) {
      return;
    }
    const timer = setTimeout(() => setGround(null), movements.sheet.duration);
    return () => clearTimeout(timer);
  }, [ground, ways]);

  useEffect(() => {
    if (pinned !== null) {
      list.current?.scrollToOffset({
        offset: pinned.offset,
        animated: !latest.current.reducedMotion,
      });
    }
  }, [list, pinned]);

  return {
    top,
    field,
    ways,
    // Nothing slides in what is found, which is shorter.
    ground: props.searches ? null : ground,
    way,
    minHeight: pinned?.minHeight,
    choose,
    focus,
    onRowHeight: useCallback(
      (key: string, height: number) => {
        heights.current.set(key, height);
        if (key === 'self' && aims.current) {
          // Its cell is measured by the list in the same turn, maybe after it.
          requestAnimationFrame(goToSelf);
        }
      },
      [goToSelf],
    ),
    /** Props of the list itself. */
    handlers: {
      onLayout: useCallback(
        ({ nativeEvent }: { nativeEvent: { layout: { height: number } } }) => {
          const { height } = nativeEvent.layout;
          const isChanged = listHeight.current !== 0 && listHeight.current !== height;
          listHeight.current = height;
          // The header has its room again: the category is looked for in what is left.
          if (isChanged) {
            goToSelf();
          }
        },
        [goToSelf],
      ),
      onContentSizeChange: useCallback(() => {
        goToSelf();
        reveal();
      }, [goToSelf, reveal]),
      // Its row is not laid out yet: near it first, then on it once it is (`onRowHeight`).
      onScrollToIndexFailed: useCallback(
        ({ index, averageItemLength }: { index: number; averageItemLength: number }) => {
          aims.current = true;
          if (averageItemLength > 0) {
            list.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
          }
        },
        [list],
      ),
      onScroll: useCallback(({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
        offset.current = nativeEvent.contentOffset.y;
      }, []),
      onScrollBeginDrag: useCallback(() => {
        aims.current = false;
      }, []),
    },
  };
}
