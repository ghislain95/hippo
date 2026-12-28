import { useFocusEffect } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import {
  AppState,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';

import type { components } from '@/api/schema.gen';
import { PLACE_THRESHOLD, placeKept, READ_THRESHOLD } from '@/features/offline/reading';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useBottomInset } from '@/ui/tabBar';
import { useReducedMotion } from '@/ui/useReducedMotion';

import type { Frame } from './contents';
import { createLive, type Live } from './live';
import { positionOf, readsAgain } from './position';

type ReadStatus = components['schemas']['ReadStatus'];

/** The reading of a fiche shown, as the copy holds it with its writes; null without a fiche. */
export type Reading = { analyzedAt: string; status: ReadStatus; progress: number } | null;

/** How often the position is recorded while it changes (RG-76). */
export const POSITION_INTERVAL_MS = 5_000;
/** A smaller move is not recorded by the timer nor when leaving. */
const MIN_MOVE = 0.01;

/** The end of a scroll by the app, that iOS rounds to a pixel. */
const ARRIVED = 1;

/** More than iOS takes for an animated scroll, whatever its length: about a third of a second. */
const LONGEST_WAY_MS = 1_000;

/** Whether what moves the fiche is reading it (RG-75, RG-149). */
type Mode =
  /** Moved by iOS alone: not touched since the opening. */
  | { kind: 'still' }
  /** Taken by a finger, not below its top yet: pulled down there, it shows its cover, and reads nothing. */
  | { kind: 'held' }
  /** Scrolled by the user: the position counts. */
  | { kind: 'reading' }
  /** Taken somewhere by the « Sommaire »; `from`, where the user's finger then found it. */
  | { kind: 'away'; from: number | null }
  /** On its way back to the place read before, `to`: what it passes by is not read. */
  | { kind: 'returning'; to: number };

type Metrics = {
  /** Null until iOS tells it: at rest under the native header. */
  offsetY: number | null;
  /** What the native header covers, status bar included. */
  insetTop: number;
  /** What the home indicator and the bar of the fiche above it cover. */
  insetBottom: number;
  /** The scroll view's height, what the bars cover included; null until laid out. */
  height: number | null;
  /** The template in the content; null until laid out. */
  templateTop: number | null;
  templateBottom: number | null;
  contentHeight: number | null;
};

/** The visible height: the scroll view's, without what the native bars cover. */
function viewport({ height, insetTop, insetBottom }: Metrics): number | null {
  return height === null ? null : height - insetTop - insetBottom;
}

/** The position measured, once the scroll view and the template are laid out. */
function measure(metrics: Metrics) {
  const { insetTop, templateBottom } = metrics;
  const visible = viewport(metrics);
  if (templateBottom === null || visible === null) {
    return null;
  }
  return positionOf({ offsetY: offsetOf(metrics), insetTop, viewport: visible, templateBottom });
}

function offsetOf({ offsetY, insetTop }: Metrics): number {
  return offsetY ?? -insetTop;
}

/** Whether the user scrolled enough since a jump, from `from`, for the reading to count again. */
function countsAgain(metrics: Metrics, from: number): boolean {
  const { insetTop, templateBottom } = metrics;
  const visible = viewport(metrics);
  return (
    templateBottom !== null &&
    visible !== null &&
    readsAgain({ from, to: offsetOf(metrics), insetTop, viewport: visible, templateBottom })
  );
}

/** Whether `position` is far enough from the last one recorded to be recorded. */
function moved(last: number | null, position: number): boolean {
  return last === null || Math.abs(position - last) >= MIN_MOVE;
}

/** Whether there is a place to go back to (RG-75). */
function keepsPlace(reading: Reading): boolean {
  return (
    reading !== null && placeKept({ read_status: reading.status, read_progress: reading.progress })
  );
}

/** Whether a fiche whose place was kept at `last` is back at its very top, however small the move. */
function placeGoes(last: number | null, position: number): boolean {
  return position < PLACE_THRESHOLD && (last ?? 0) >= PLACE_THRESHOLD;
}

export type ReadingPosition = {
  /**
   * The percentage the progress bar shows: the position measured, else the one recorded. Not a
   * state: a scroll draws only what reads it (design D7 of fiche-redesign).
   */
  percent: Live<number>;
  /**
   * Whether the user has reached the end of the fiche, by reading it: neither by a jump nor by « Lu ».
   * Never of a fiche already read when it was opened, nor while nothing is recorded (living-fiche design
   * D8).
   */
  ended: Live<boolean>;
  /**
   * Whether the end of the fiche shows now, whatever brought it there and whether it is read: at once in
   * one that holds in the screen (fiche-end design D2).
   */
  atEnd: Live<boolean>;
  /** « Reprendre à N % », while offered (RG-76). */
  offer: number | null;
  acceptOffer: () => void;
  dismissOffer: () => void;
  /** Turns the recording off until the fiche is opened again: a forced Non lu, a deletion. */
  stop: () => void;
  /**
   * « J'ai lu » (fiche-end design D1): records the position reached, for its place to be the one of now,
   * then turns the recording off, as `stop`. `goOn` turns it on again if it was, for a write that the
   * iPhone could not keep; `wasToRead`, whether the item was to read when it was opened, with its fiche
   * or not yet, or is so again since (« Garder à lire »).
   */
  finish: () => { recorded: Promise<void>; goOn: () => void; wasToRead: boolean };
  /**
   * Tells that the fiche opens one of its own sheets (Annoter, Corriger): the focus it loses then
   * is not leaving the fiche, which is not read for it (RG-76).
   */
  openSheet: () => void;
  /** The fiche as it is laid out now, for the « Sommaire ». */
  frame: () => Frame;
  /**
   * Takes the fiche to an offset without reading it (RG-149): neither the position kept nor the
   * status change until the user has scrolled a screen from there. The place read is kept.
   */
  jump: (offsetY: number) => void;
  /** The place read before the jumps, in percent; null without one worth going back to. */
  placeLeft: () => number | null;
  /** Takes the fiche back there, where the reading counts again. */
  comeBack: () => void;
  /** Whether the fiche is on its way where the app takes it: what it passes by is not to be told. */
  onItsWay: () => boolean;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onScrollBeginDrag: () => void;
  onMomentumScrollEnd: () => void;
  onLayout: (event: LayoutChangeEvent) => void;
  onTemplateLayout: (event: LayoutChangeEvent) => void;
  onContentSizeChange: (width: number, height: number) => void;
};

/**
 * Measures and records the reading of a fiche (design D12, RG-75, RG-76). `ready` tells that the
 * copy answered for the item as it is now: the opening is decided once, on that answer. Only a
 * fiche records a position, only while recording is on, and only a position the user scrolled to:
 * the insets iOS adjusts at the opening move the content without the user reading anything.
 * `coveredBottom` is what the fiche lays over its own bottom: what is under it is not seen.
 * `beforeScroll` is called before each scroll that the fiche makes itself (design D6). Going to
 * a section is not reading either (RG-149, fiche-redesign design D5).
 */
export function useReadingPosition(
  itemId: string,
  reading: Reading,
  ready: boolean,
  scrollRef: RefObject<ScrollViewInstance | null>,
  { coveredBottom = 0, beforeScroll }: { coveredBottom?: number; beforeScroll: () => void },
): ReadingPosition {
  const writes = useItemWrites();
  const latest = useRef(reading);
  useEffect(() => {
    latest.current = reading;
  }, [reading]);
  const reducedMotion = useReducedMotion();
  const metrics = useRef<Metrics>({
    offsetY: null,
    insetTop: 0,
    insetBottom: 0,
    height: null,
    templateTop: null,
    templateBottom: null,
    contentHeight: null,
  });
  // The insets iOS adjusts are in no event: the `contentInset` of a scroll event is the scroll
  // view's own, zero here (`_scrollViewMetrics` of RCTScrollViewComponentView.mm).
  const insetTop = useHeaderHeight();
  const bottom = useBottomInset();
  const insetBottom = bottom + coveredBottom;
  const [atEnd] = useState(() => createLive(false));
  const tellEnd = useCallback(() => {
    const position = measure(metrics.current);
    atEnd.set(position !== null && (position.short || Math.round(position.value * 100) === 100));
  }, [atEnd]);
  useEffect(() => {
    metrics.current.insetTop = insetTop;
    metrics.current.insetBottom = insetBottom;
    tellEnd();
  }, [insetTop, insetBottom, tellEnd]);
  /** The last position at which the reading counted; null until a scroll below the top. */
  const current = useRef<number | null>(null);
  const mode = useRef<Mode>({ kind: 'still' });
  /** The place read before the jumps, from 0 to 1: « Revenir à N % ». */
  const left = useRef<number | null>(null);
  /** The position last recorded, or the copy's at the opening. */
  const last = useRef<number | null>(null);
  /**
   * The last position recorded without a word to the screens, by the timer or the background: with the
   * network off, they would show the one of before until the next sync.
   */
  const untold = useRef<Promise<void> | null>(null);
  const recording = useRef(false);
  const opened = useRef(false);
  /** The percentage measured, on the fiche analysed at `on`: a fiche replaced shows its own. */
  const measured = useRef<{ percent: number; on: string } | null>(null);
  const [percent] = useState(() => createLive(0));
  const [ended] = useState(() => createLive(false));
  /** Not read yet when it was opened, or analysed: its end is still to be reached. */
  const toFinish = useRef(false);
  /** The item was « À lire » when it was opened, before its opening made it read. */
  const openedToRead = useRef(false);
  useLayoutEffect(() => {
    const mine = measured.current;
    percent.set(
      reading !== null && mine?.on === reading.analyzedAt
        ? mine.percent
        : Math.round((reading?.progress ?? 0) * 100),
    );
  }, [reading, percent]);
  const sheetOpen = useRef(false);
  // The reading at the opening, taken once while rendering: the offer to resume follows from it.
  const [openedWith, setOpenedWith] = useState<{ reading: Reading } | null>(null);
  if (openedWith === null && ready) {
    setOpenedWith({ reading });
  }
  const [offerClosed, setOfferClosed] = useState(false);
  const atOpening = openedWith?.reading ?? null;
  const analyzedAt = reading?.analyzedAt ?? null;
  // Another analysis starts again from 0 (RG-62): the position of the opening is not one of its own.
  // The place is kept now too: « Ne plus reprendre » gives it up on the open fiche.
  const offer =
    !offerClosed &&
    atOpening !== null &&
    atOpening.analyzedAt === analyzedAt &&
    keepsPlace(atOpening) &&
    keepsPlace(reading)
      ? Math.round(atOpening.progress * 100)
      : null;

  /** Shows a percentage measured on the fiche as it is now. */
  const show = useCallback(
    (measuredPercent: number) => {
      if (latest.current !== null) {
        measured.current = { percent: measuredPercent, on: latest.current.analyzedAt };
        percent.set(measuredPercent);
      }
    },
    [percent],
  );

  const record = useCallback(
    (position: number, notify: boolean) => {
      const shown = latest.current;
      if (shown === null || !recording.current) {
        return;
      }
      last.current = position;
      // Rejects only when the copy is unavailable: the screen already says so.
      const recorded = writes
        .recordPosition(itemId, position, shown.analyzedAt, { notify })
        .catch(() => undefined);
      untold.current = notify ? null : recorded;
    },
    [itemId, writes],
  );

  // The opening (RG-75): an item to read is read at once; nothing else is recorded.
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
    toFinish.current = opening.status !== 'read';
    openedToRead.current = opening.status === 'to_read';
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
    mode.current = { kind: 'still' };
    left.current = null;
    last.current = reading?.progress ?? null;
    toFinish.current = reading !== null && reading.status !== 'read';
    ended.set(false);
  }, [analyzedAt, reading, ended]);

  /** Leaving (focus lost, unmount) or going to the background: the position, or 1 when short. */
  const leave = useCallback(
    (notify: boolean) => {
      const shown = latest.current;
      if (!recording.current || shown === null) {
        return;
      }
      const position = measure(metrics.current);
      // Not `isRead`, here and below: an item is read once opened, its end is still to reach.
      const unfinished = shown.status !== 'read';
      const reached = position?.short && unfinished ? 1 : current.current;
      if (
        reached !== null &&
        (moved(last.current, reached) || (unfinished && placeGoes(last.current, reached)))
      ) {
        record(reached, notify);
      } else if (notify && untold.current !== null) {
        // Told, not recorded again: the item may have been read further on the other iPhone since.
        void untold.current.then(() => writes.tellScreens());
        untold.current = null;
      }
    },
    [record, writes],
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
          !moved(last.current, position) ||
          // A place goes when the fiche is left, not while its first screen is read again: the card it
          // was opened from would leave, then come back as another.
          (shown.status !== 'read' && placeGoes(last.current, position))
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

  /**
   * Whether what is shown now counts as read: the first scroll below the top, the state left by a jump
   * and a way back end here.
   */
  const counts = (): boolean => {
    const { current: now } = mode;
    const m = metrics.current;
    const over =
      (now.kind === 'held' && offsetOf(m) > ARRIVED - m.insetTop) ||
      (now.kind === 'away' && now.from !== null && countsAgain(m, now.from)) ||
      (now.kind === 'returning' && Math.abs(offsetOf(m) - now.to) <= ARRIVED);
    if (over) {
      mode.current = { kind: 'reading' };
      setOfferClosed(true);
    }
    return mode.current.kind === 'reading';
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement } = event.nativeEvent;
    const m = metrics.current;
    m.offsetY = contentOffset.y;
    m.height = layoutMeasurement?.height ?? m.height;
    tellEnd();
    if (!counts()) {
      return;
    }
    const position = measure(m);
    if (position === null || position.short) {
      return;
    }
    const { value } = position;
    current.current = value;
    const percentNow = Math.round(value * 100);
    show(percentNow);
    // Recorded, it makes the fiche « Lu »: its end comes once, today and later.
    if (percentNow === 100 && toFinish.current && recording.current) {
      ended.set(true);
    }
    const passes = (threshold: number) => value >= threshold && (last.current ?? 0) < threshold;
    // At once, the screens told: its end is reached, or its place is kept from now on, so that what is
    // under the fiche is up to date before it closes (RG-75, RG-101). Upwards only, as for the timer.
    if (passes(READ_THRESHOLD) || (latest.current?.status !== 'read' && passes(PLACE_THRESHOLD))) {
      record(value, true);
    }
  };

  /**
   * When the scroll of the app is over at the latest, 0 when none is on its way: iOS tells its end, or
   * a finger stops it, but a touch, the status bar or VoiceOver may cut it without a word.
   */
  const arrivesBy = useRef(0);
  const scrollTo = useCallback(
    (y: number) => {
      beforeScroll();
      // iOS moves nothing when it is already there, and then tells no end; without animation, there is
      // no way to go.
      const goes = !reducedMotion && Math.abs(offsetOf(metrics.current) - y) > ARRIVED;
      arrivesBy.current = goes ? Date.now() + LONGEST_WAY_MS : 0;
      scrollRef.current?.scrollTo({ y, animated: !reducedMotion });
    },
    [beforeScroll, scrollRef, reducedMotion],
  );

  /**
   * Takes the fiche back to a place read before, « Reprendre » and « Revenir » alike; false when
   * nothing is laid out. What it passes by is not read: the reading counts again once there. Not to
   * the percentage shown: 94.6 % is offered as « 95 % », which is the end of the fiche (RG-75).
   */
  const goBackTo = useCallback(
    (progress: number): boolean => {
      const { templateBottom, insetTop: top } = metrics.current;
      const visible = viewport(metrics.current);
      if (templateBottom === null || visible === null) {
        return false;
      }
      current.current = progress;
      show(Math.round(progress * 100));
      // Never above the top: the end of the fiche may show without scrolling by now.
      const to = progress * Math.max(templateBottom - visible, 0) - top;
      scrollTo(to);
      // Already there, iOS sends no scroll event.
      const there = Math.abs(offsetOf(metrics.current) - to) <= ARRIVED;
      mode.current = there ? { kind: 'reading' } : { kind: 'returning', to };
      return true;
    },
    [show, scrollTo],
  );

  const acceptOffer = () => {
    setOfferClosed(true);
    if (offer !== null && atOpening !== null) {
      goBackTo(atOpening.progress);
    }
  };

  const jump = useCallback(
    (y: number) => {
      if (mode.current.kind !== 'away') {
        // Several jumps in a row keep the place read before the first.
        left.current =
          current.current ?? (latest.current?.status === 'in_progress' ? last.current : null);
      }
      mode.current = { kind: 'away', from: null };
      setOfferClosed(true);
      scrollTo(y);
    },
    [scrollTo],
  );

  const placeLeft = useCallback(() => {
    const place = Math.round((left.current ?? 0) * 100);
    return place >= 1 ? place : null;
  }, []);

  const comeBack = useCallback(() => {
    if (left.current !== null && goBackTo(left.current)) {
      left.current = null;
    }
  }, [goBackTo]);

  const frame = useCallback((): Frame => {
    const { insetTop: barHeight, height, templateTop, contentHeight } = metrics.current;
    return {
      offsetY: offsetOf(metrics.current),
      barHeight,
      insetBottom: bottom,
      height,
      templateY: templateTop,
      contentHeight,
    };
  }, [bottom]);

  const onItsWay = useCallback(() => Date.now() < arrivesBy.current, []);
  const stop = useCallback(() => {
    recording.current = false;
  }, []);
  const finish = useCallback(() => {
    const [was, before] = [recording.current, last.current];
    const reached = current.current;
    // Back at its very top, it keeps the place it had, which leaving it would take away.
    if (reached !== null && moved(last.current, reached) && !placeGoes(last.current, reached)) {
      record(reached, false);
    }
    recording.current = false;
    return {
      recorded: untold.current ?? Promise.resolve(),
      // One opened before its analysis is still « À lire » now: nothing has read it.
      wasToRead: openedToRead.current || latest.current?.status === 'to_read',
      goOn: () => {
        recording.current = was;
        // What was just recorded may not have been kept either.
        last.current = before;
      },
    };
  }, [record]);
  const openSheet = useCallback(() => {
    sheetOpen.current = true;
  }, []);
  const onTemplateLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { y, height } = event.nativeEvent.layout;
      metrics.current.templateTop = y;
      metrics.current.templateBottom = y + height;
      tellEnd();
    },
    [tellEnd],
  );

  return {
    percent,
    ended,
    atEnd,
    offer,
    acceptOffer,
    dismissOffer: () => setOfferClosed(true),
    stop,
    finish,
    openSheet,
    frame,
    jump,
    placeLeft,
    comeBack,
    onItsWay,
    onScroll,
    onMomentumScrollEnd: () => {
      arrivesBy.current = 0;
    },
    onScrollBeginDrag: () => {
      arrivesBy.current = 0;
      const { current: now } = mode;
      if (now.kind === 'returning') {
        // Stopped on its way: the place is still to go back to.
        left.current = current.current;
      }
      if (now.kind === 'still') {
        mode.current = { kind: 'held' };
      } else if (now.kind === 'returning' || (now.kind === 'away' && now.from === null)) {
        mode.current = { kind: 'away', from: offsetOf(metrics.current) };
      }
    },
    onLayout: (event) => {
      metrics.current.height = event.nativeEvent.layout.height;
      tellEnd();
    },
    onTemplateLayout,
    onContentSizeChange: (_width, height) => {
      metrics.current.contentHeight = height;
    },
  };
}
