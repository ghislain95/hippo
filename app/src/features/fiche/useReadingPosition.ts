import { useFocusEffect } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  AppState,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { components } from '@/api/schema.gen';
import { READ_THRESHOLD } from '@/features/offline/reading';
import { useItemWrites } from '@/features/offline/useItemWrites';

import { positionOf } from './position';

type ReadStatus = components['schemas']['ReadStatus'];

/** The reading of a fiche shown, as the copy holds it with its writes; null without a fiche. */
export type Reading = { analyzedAt: string; status: ReadStatus; progress: number } | null;

/** How often the position is recorded while it changes (RG-76). */
export const POSITION_INTERVAL_MS = 5_000;
/** A smaller move is not recorded by the timer nor when leaving. */
const MIN_MOVE = 0.01;

type Metrics = {
  offsetY: number;
  /** What the native header covers, status bar included. */
  insetTop: number;
  /** What the native tab bar and the bar of the fiche above it cover. */
  insetBottom: number;
  /** The scroll view's height, what the bars cover included; null until laid out. */
  height: number | null;
  /** The bottom of the template in the content; null until laid out. */
  templateBottom: number | null;
};

/** The visible height: the scroll view's, without what the native bars cover. */
function viewport({ height, insetTop, insetBottom }: Metrics): number | null {
  return height === null ? null : height - insetTop - insetBottom;
}

/** The position measured, once the scroll view and the template are laid out. */
function measure(metrics: Metrics) {
  const { offsetY, insetTop, templateBottom } = metrics;
  const visible = viewport(metrics);
  if (templateBottom === null || visible === null) {
    return null;
  }
  return positionOf({ offsetY, insetTop, viewport: visible, templateBottom });
}

/** Whether `position` is far enough from the last one recorded to be recorded. */
function moved(last: number | null, position: number): boolean {
  return last === null || Math.abs(position - last) >= MIN_MOVE;
}

export type ReadingPosition = {
  /** The percentage the progress bar shows: the position measured, else the one recorded. */
  percent: number;
  /** « Reprendre à N % », while offered (RG-76). */
  offer: number | null;
  acceptOffer: () => void;
  dismissOffer: () => void;
  /** Turns the recording off until the fiche is opened again: a forced Non lu, a deletion. */
  stop: () => void;
  /**
   * Tells that the fiche opens one of its own sheets (Annoter, Corriger): the focus it loses then
   * is not leaving the fiche, which is not read for it (RG-76).
   */
  openSheet: () => void;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onScrollBeginDrag: () => void;
  onLayout: (event: LayoutChangeEvent) => void;
  onTemplateLayout: (event: LayoutChangeEvent) => void;
  onOfferLayout: (event: LayoutChangeEvent) => void;
};

/**
 * Measures and records the reading of a fiche (design D12, RG-75, RG-76). `ready` tells that the
 * copy answered for the item as it is now: the opening is decided once, on that answer. Only a
 * fiche records a position, only while recording is on, and only a position the user scrolled to:
 * the insets iOS adjusts at the opening move the content without the user reading anything.
 * `coveredBottom` is what the fiche lays over its own bottom: what is under it is not seen.
 */
export function useReadingPosition(
  itemId: string,
  reading: Reading,
  ready: boolean,
  scrollRef: RefObject<ScrollViewInstance | null>,
  { coveredBottom = 0 }: { coveredBottom?: number } = {},
): ReadingPosition {
  const writes = useItemWrites();
  const latest = useRef(reading);
  useEffect(() => {
    latest.current = reading;
  }, [reading]);
  const metrics = useRef<Metrics>({
    offsetY: 0,
    insetTop: 0,
    insetBottom: 0,
    height: null,
    templateBottom: null,
  });
  // The insets iOS adjusts are in no event: the `contentInset` of a scroll event is the scroll
  // view's own, zero here (`_scrollViewMetrics` of RCTScrollViewComponentView.mm).
  const insetTop = useHeaderHeight();
  const { bottom } = useSafeAreaInsets();
  const insetBottom = bottom + coveredBottom;
  useEffect(() => {
    metrics.current.insetTop = insetTop;
    metrics.current.insetBottom = insetBottom;
  }, [insetTop, insetBottom]);
  /** The position the user scrolled to; null until a drag. */
  const current = useRef<number | null>(null);
  const dragged = useRef(false);
  /** The position last recorded, or the copy's at the opening. */
  const last = useRef<number | null>(null);
  const recording = useRef(false);
  const opened = useRef(false);
  /** The percentage measured, on the fiche analysed at `on`: a fiche replaced shows its own. */
  const [measured, setMeasured] = useState<{ percent: number; on: string } | null>(null);
  const sheetOpen = useRef(false);
  // The reading at the opening, taken once while rendering: the offer to resume follows from it.
  const [openedWith, setOpenedWith] = useState<{ reading: Reading } | null>(null);
  if (openedWith === null && ready) {
    setOpenedWith({ reading });
  }
  const [offerClosed, setOfferClosed] = useState(false);
  const offerHeight = useRef(0);
  const atOpening = openedWith?.reading ?? null;
  const analyzedAt = reading?.analyzedAt ?? null;
  // Another analysis starts again from 0 (RG-62): the position of the opening is not one of its own.
  const offer =
    !offerClosed &&
    atOpening?.status === 'in_progress' &&
    atOpening.analyzedAt === analyzedAt &&
    Math.round(atOpening.progress * 100) >= 1
      ? Math.round(atOpening.progress * 100)
      : null;

  const record = useCallback(
    (position: number, notify: boolean) => {
      const shown = latest.current;
      if (shown === null || !recording.current) {
        return;
      }
      last.current = position;
      // Rejects only when the copy is unavailable: the screen already says so.
      writes.recordPosition(itemId, position, shown.analyzedAt, { notify }).catch(() => undefined);
    },
    [itemId, writes],
  );

  // The opening (RG-75): a fiche to read is in progress at once; nothing else is recorded.
  useEffect(() => {
    if (openedWith === null || opened.current) {
      return;
    }
    opened.current = true;
    const { reading: opening } = openedWith;
    latest.current = opening;
    recording.current = opening !== null;
    if (opening === null) {
      return;
    }
    last.current = opening.progress;
    if (opening.status === 'to_read') {
      // Rejects only when the copy is unavailable: the screen already says so.
      writes.startReading(itemId, opening.analyzedAt).catch(() => undefined);
    }
  }, [openedWith, itemId, writes]);

  // A sync that replaces the fiche shown (another analysis, RG-62): what was measured on the
  // fiche before means nothing on this one. Its reading starts again from what the copy says.
  const measuredOn = useRef(analyzedAt);
  useEffect(() => {
    if (analyzedAt === measuredOn.current) {
      return;
    }
    measuredOn.current = analyzedAt;
    current.current = null;
    dragged.current = false;
    last.current = reading?.progress ?? null;
  }, [analyzedAt, reading]);

  /** Leaving (focus lost, unmount) or going to the background: the position, or 1 when short. */
  const leave = useCallback(
    (notify: boolean) => {
      const shown = latest.current;
      if (!recording.current || shown === null) {
        return;
      }
      const position = measure(metrics.current);
      if (position?.short && shown.status !== 'read' && (last.current ?? 0) < 1) {
        record(1, notify);
      } else if (current.current !== null && moved(last.current, current.current)) {
        record(current.current, notify);
      }
    },
    [record],
  );

  // Unmounted while one of its sheets was shown: the fiche is left then.
  const leaveRef = useRef(leave);
  useEffect(() => {
    leaveRef.current = leave;
  }, [leave]);
  useEffect(
    () => () => {
      if (sheetOpen.current) {
        leaveRef.current(true);
      }
    },
    [],
  );

  // Going to the background writes the position, a sheet of the fiche shown or not; `leave`
  // records nothing once recording is off.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        leaveRef.current(false);
      }
    });
    return () => subscription.remove();
  }, []);

  useFocusEffect(
    useCallback(() => {
      sheetOpen.current = false;
      const timer = setInterval(() => {
        const shown = latest.current;
        const position = current.current;
        if (
          !recording.current ||
          shown === null ||
          position === null ||
          !moved(last.current, position)
        ) {
          return;
        }
        // The screens around read the copy again only when the status shown changes (D7).
        record(position, position >= READ_THRESHOLD && shown.status !== 'read');
      }, POSITION_INTERVAL_MS);
      return () => {
        clearInterval(timer);
        if (!sheetOpen.current) {
          leave(true);
        }
      };
    }, [leave, record]),
  );

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement } = event.nativeEvent;
    const m = metrics.current;
    m.offsetY = contentOffset.y;
    m.height = layoutMeasurement?.height ?? m.height;
    if (!dragged.current) {
      return;
    }
    const position = measure(m);
    if (position === null || position.short) {
      return;
    }
    current.current = position.value;
    if (latest.current !== null) {
      setMeasured({ percent: Math.round(position.value * 100), on: latest.current.analyzedAt });
    }
    if (position.value >= READ_THRESHOLD && (last.current ?? 0) < READ_THRESHOLD) {
      record(position.value, true);
    }
  };

  const acceptOffer = () => {
    setOfferClosed(true);
    const { templateBottom } = metrics.current;
    const visible = viewport(metrics.current);
    if (offer === null || atOpening === null || templateBottom === null || visible === null) {
      return;
    }
    // Not the percentage shown: 94.6 % is offered as « 95 % », where the fiche becomes read (RG-75).
    const { progress } = atOpening;
    dragged.current = true;
    current.current = progress;
    if (latest.current !== null) {
      setMeasured({ percent: offer, on: latest.current.analyzedAt });
    }
    // The offer is above the template and goes now: the template ends that much higher.
    const span = templateBottom - offerHeight.current - visible;
    scrollRef.current?.scrollTo({
      // Never above the top: the end of the fiche may show without scrolling by now.
      y: progress * Math.max(span, 0) - insetTop,
      animated: true,
    });
  };

  return {
    percent:
      measured !== null && measured.on === analyzedAt
        ? measured.percent
        : reading === null
          ? 0
          : Math.round(reading.progress * 100),
    offer,
    acceptOffer,
    dismissOffer: () => setOfferClosed(true),
    stop: () => {
      recording.current = false;
    },
    openSheet: () => {
      sheetOpen.current = true;
    },
    onScroll,
    onScrollBeginDrag: () => {
      dragged.current = true;
      setOfferClosed(true);
    },
    onLayout: (event) => {
      metrics.current.height = event.nativeEvent.layout.height;
    },
    onTemplateLayout: (event) => {
      const { y, height } = event.nativeEvent.layout;
      metrics.current.templateBottom = y + height;
    },
    onOfferLayout: (event) => {
      offerHeight.current = event.nativeEvent.layout.height;
    },
  };
}
