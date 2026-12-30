import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Animated,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type View,
} from 'react-native';

import { tick } from '@/ui/haptics';

import type { Place } from './draft';
import { aimAt, boxesOf, liftOver, sameAim, samePlace, type Aim, type RowBox } from './dropAt';
import { edgeSpeed } from './edgeScroll';
import { createListOffset } from './listOffset';

/** The longest frame the list makes up for: after a hitch it goes on, it does not jump. */
const LONGEST_FRAME_MS = 50;
/** How long the finger rests on a category before it unfolds. */
const UNFOLD_MS = 650;

export type DragRow = Omit<RowBox, 'y' | 'height'>;

/** The category dragged, and every one it takes with it. */
export type Dragged = {
  id: number;
  branch: ReadonlySet<number>;
  /** How far under its copy its row is as it is taken, in points: the copy rises from it. */
  from: number;
};

type Options = {
  /** The rows drawn, in order. */
  rows: readonly DragRow[];
  /** The column of the handles, from the right edge of the view. */
  handles: { right: number; width: number };
  /** The bottom of the native header and the top of the home indicator, in the window. */
  visible: { top: number; bottom: number };
  /** Whether a row can be grabbed now. */
  enabled: boolean;
  branchOf: (id: number) => ReadonlySet<number>;
  onGrab: () => void;
  /** The finger rested on a category: it unfolds if it is folded and has something to show. */
  onRest: (id: number) => void;
  /**
   * Let go; `null` where nothing can be dropped, and when iOS took the touch away. `heldAt`: the top of its
   * copy then, from that of the rows.
   */
  onRelease: (id: number, place: Place | null, heldAt: number) => void;
};

/**
 * Dragging a row by its handle (category-order design D9, D10). The touch belongs to a view around
 * the list: React Native blocks a native scroll only when the responder is an ancestor of the
 * scroll view (`RCTScrollViewComponentView.mm`, `_shouldDisableScrollInteraction`). To be seen
 * again on the simulator at each update of React Native.
 */
export function useDrag(options: Options) {
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });

  const area = useRef<React.ComponentRef<typeof View>>(null);
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [aim, setAim] = useState<Aim | null>(null);

  // Native values: the copy and the mark move without a commit of the tree of views.
  /** The bottom of the copy, from the top of the view. */
  const [copyBottom] = useState(() => new Animated.Value(0, { useNativeDriver: true }));
  /** The offset of the list, kept by the native side itself while the list scrolls. */
  const [scrolled] = useState(() => new Animated.Value(0, { useNativeDriver: true }));
  const [offset] = useState(createListOffset);
  const [onScroll] = useState(() =>
    Animated.event<NativeScrollEvent>([{ nativeEvent: { contentOffset: { y: scrolled } } }], {
      useNativeDriver: true,
      listener: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
        offset.told(nativeEvent.contentOffset.y, Date.now()),
    }),
  );

  const frame = useRef({ left: 0, top: 0, width: 0, height: 0 });
  const contentHeight = useRef(0);
  const rowsTop = useRef(0);
  const layouts = useRef(new Map<number, { y: number; height: number }>());
  const boxes = useRef<readonly RowBox[]>([]);
  const touch = useRef<(Dragged & { identifier: number; pageY: number; lift: number }) | null>(
    null,
  );
  const aimed = useRef<Aim | null>(null);
  const rest = useRef<{ id: number; since: number; told: boolean } | null>(null);

  /** What iOS adds to the list for the header and the home indicator, wherever the list starts. */
  const insets = useCallback(() => {
    const { top, height } = frame.current;
    const { visible } = latest.current;
    return {
      top: Math.max(0, visible.top - top),
      bottom: Math.max(0, top + height - visible.bottom),
    };
  }, []);

  const offsetNow = useCallback(() => offset.at() ?? -insets().top, [insets, offset]);

  const inContent = useCallback(
    (pageY: number) => pageY - frame.current.top + offsetNow(),
    [offsetNow],
  );

  /** The boxes of the rows drawn; those of before until every row has said where it is. */
  const boxesNow = useCallback(() => {
    boxes.current = boxesOf(latest.current.rows, layouts.current, rowsTop.current) ?? boxes.current;
    return boxes.current;
  }, []);
  /** Not while rows fold between them: the row under the finger would not be the one taken. */
  const areAtRest = () => boxesOf(latest.current.rows, layouts.current, rowsTop.current) !== null;
  const heightOf = useCallback((id: number) => layouts.current.get(id)?.height ?? 0, []);

  const measure = useCallback(() => {
    // Answers at once, from the tree of views (UIManagerBinding.cpp, `measure`).
    area.current?.measure((_x, _y, width, height, left, top) => {
      frame.current = { left, top, width, height };
    });
  }, []);

  const handleUnder = useCallback(
    ({ nativeEvent }: GestureResponderEvent): RowBox | null => {
      const { left, width } = frame.current;
      const { handles } = latest.current;
      const right = left + width - handles.right;
      if (nativeEvent.pageX < right - handles.width || nativeEvent.pageX > right) {
        return null;
      }
      const y = inContent(nativeEvent.pageY);
      return boxesNow().find((box) => y >= box.y && y < box.y + box.height) ?? null;
    },
    [boxesNow, inContent],
  );

  /** The place under the finger; the copy stays above the row it is on. */
  const takeAim = useCallback(() => {
    const held = touch.current;
    let next: Aim | null = null;
    if (held !== null) {
      const y = inContent(held.pageY);
      next = aimAt(y, boxesNow(), held.branch);
      held.lift = liftOver(y, boxesNow(), held.lift);
      copyBottom.setValue(held.pageY - frame.current.top - held.lift);
    }
    if (!sameAim(aimed.current, next)) {
      const before = aimed.current?.place;
      if (next !== null && (before === undefined || !samePlace(before, next.place))) {
        tick();
      }
      aimed.current = next;
      setAim(next);
    }
    return next;
  }, [boxesNow, copyBottom, inContent]);

  const follow = useCallback(
    ({ nativeEvent }: GestureResponderEvent) => {
      const current = touch.current;
      // A second finger moves nothing.
      const moved = nativeEvent.changedTouches.find(
        (other) => other.identifier === current?.identifier,
      );
      if (current !== null && moved !== undefined) {
        current.pageY = moved.pageY;
        copyBottom.setValue(moved.pageY - frame.current.top - current.lift);
      }
    },
    [copyBottom],
  );

  const release = useCallback(
    (place: Place | null) => {
      const held = touch.current;
      touch.current = null;
      aimed.current = null;
      rest.current = null;
      offset.letGo();
      setAim(null);
      setDragged(null);
      if (held !== null) {
        const bottom = inContent(held.pageY) - held.lift - rowsTop.current;
        latest.current.onRelease(held.id, place, bottom - heightOf(held.id));
      }
    },
    [heightOf, inContent, offset],
  );

  // One loop for as long as a row is dragged: the scroll near an edge, the place, the rest.
  useEffect(() => {
    if (dragged === null) {
      return;
    }
    let last: number | null = null;
    let request = 0;

    const scrollNearEdge = (elapsed: number) => {
      if (touch.current === null) {
        return;
      }
      const { top, height } = frame.current;
      const inset = insets();
      const visible = { top: inset.top, bottom: height - inset.bottom };
      const speed = edgeSpeed(touch.current.pageY - top, visible);
      // Our own limits: those of React Native ignore the insets iOS adjusts.
      const first = -inset.top;
      const furthest = Math.max(first, contentHeight.current - visible.bottom);
      const from = offsetNow();
      const to = Math.min(furthest, Math.max(first, from + (speed * elapsed) / 1000));
      if (speed !== 0 && to !== from) {
        offset.sendTo(to);
        list.current?.scrollTo({ y: to, animated: false });
      }
    };

    const restOn = (id: number | null, now: number) => {
      if (id === null) {
        rest.current = null;
      } else if (rest.current?.id !== id) {
        rest.current = { id, since: now, told: false };
      } else if (!rest.current.told && now - rest.current.since >= UNFOLD_MS) {
        rest.current.told = true;
        latest.current.onRest(id);
      }
    };

    const step = (now: number) => {
      scrollNearEdge(Math.min(now - (last ?? now), LONGEST_FRAME_MS));
      last = now;
      const place = takeAim()?.place;
      restOn(place?.kind === 'onto' ? place.parentId : null, now);
      request = requestAnimationFrame(step);
    };
    request = requestAnimationFrame(step);
    return () => cancelAnimationFrame(request);
  }, [dragged, insets, offset, offsetNow, takeAim]);

  const onStartShouldSetResponderCapture = (event: GestureResponderEvent) => {
    if (!options.enabled || event.nativeEvent.touches.length > 1 || !offset.isStill(Date.now())) {
      return false;
    }
    measure();
    return areAtRest() && handleUnder(event) !== null;
  };

  const onResponderGrant = (event: GestureResponderEvent) => {
    const box = handleUnder(event);
    if (box === null) {
      return;
    }
    const { identifier, pageY } = event.nativeEvent;
    const row: Dragged = {
      id: box.id,
      branch: options.branchOf(box.id),
      from: box.y + 2 * box.height - inContent(pageY),
    };
    touch.current = { ...row, identifier, pageY, lift: box.height };
    offset.hold();
    copyBottom.setValue(pageY - frame.current.top - box.height);
    scrolled.setValue(offsetNow());
    options.onGrab();
    setDragged(row);
  };

  const drop = (event: GestureResponderEvent) => {
    follow(event);
    release(takeAim()?.place ?? null);
  };

  /**
   * The finger that drags is lifted while another one stays on the list: no release comes before
   * the last one. Alone, its end is followed by a release, or by a termination when iOS takes the
   * touch away, which an end does not tell apart (`ResponderEventPlugin`).
   */
  const onResponderEnd = (event: GestureResponderEvent) => {
    const { touches, changedTouches } = event.nativeEvent;
    const lifted = changedTouches.some(
      ({ identifier }) => identifier === touch.current?.identifier,
    );
    if (lifted && touches.length > 0) {
      drop(event);
    }
  };

  const onRowLayout = useCallback((id: number, { nativeEvent }: LayoutChangeEvent) => {
    const { y, height } = nativeEvent.layout;
    layouts.current.set(id, { y, height });
  }, []);

  const onRowsLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    rowsTop.current = nativeEvent.layout.y;
  }, []);

  const onContentSizeChange = useCallback((_width: number, height: number) => {
    contentHeight.current = height;
  }, []);

  return {
    dragged,
    aim,
    copyBottom,
    scrolled,
    /** For the view around the list, which is as large as it. */
    areaProps: {
      ref: area,
      // Kept in the native tree: the responder must be an ancestor of the list there too.
      collapsable: false,
      onLayout: measure,
      onStartShouldSetResponderCapture,
      onResponderGrant,
      onResponderMove: follow,
      onResponderTerminationRequest: () => false,
      onResponderEnd,
      onResponderRelease: drop,
      onResponderTerminate: () => release(null),
    },
    /** For the `Animated.ScrollView`. */
    listProps: {
      ref: list,
      onScroll,
      // Every frame: the mark follows the list by these events.
      scrollEventThrottle: 1,
      scrollToOverflowEnabled: true,
      contentInsetAdjustmentBehavior: 'automatic' as const,
      onContentSizeChange,
    },
    onRowsLayout,
    onRowLayout,
    /** The height of a row, as it was last laid out; 0 for one that never was. */
    heightOf,
  };
}
