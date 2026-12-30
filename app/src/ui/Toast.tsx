import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { timingOf } from './motion/movements';
import { useTabsHidden } from './tabBar';
import { ThemedText } from './ThemedText';
import { useTheme } from './theme/useTheme';
import { useReducedMotion } from './useReducedMotion';

/** How long a message stays; twice as long while VoiceOver runs, to reach « Annuler ». */
const SHOWN_MS = 5_000;
const SHOWN_WITH_VOICEOVER_MS = 10_000;

/**
 * After an action, how long what would undo it takes no touch: the second of a double touch on its
 * button would.
 */
export const UNDO_AFTER_MS = 400;

export type Toast = {
  /** What the action did, or why it did nothing. */
  text: string;
  /** A touch on it closes it: a long one covers the screen at the largest text sizes. */
  closesOnTouch?: boolean;
  /** Brings back what was before the action; without it, no « Annuler ». */
  undo?: () => void;
  /**
   * How long « Annuler » takes no touch (ms), for an action whose button may be under it or near:
   * the second of a double touch would undo it. By default it answers at once.
   */
  undoAfter?: number;
  /** What it is about, when something else may make it false: `useToastBack` then takes it away. */
  about?: string;
};

const UNDO = 'Annuler';

const ShowContext = createContext<(toast: Toast) => void>(() => undefined);

/** Shows a message at the bottom of the screen (`ToastProvider`); the same function at each render. */
export const useToast = (): ((toast: Toast) => void) => useContext(ShowContext);

const BackContext = createContext<(about: string) => void>(() => undefined);

/** Takes away the message about this, when it is the one shown; never another one. */
export const useToastBack = (): ((about: string) => void) => useContext(BackContext);

const RoomContext = createContext<(id: string, height: number) => void>(() => undefined);

/**
 * Keeps the message above what floats at the bottom of a screen: its height over the tab bar or, where
 * the tabs left their place, over the home indicator (`FloatingBar` tells it); 0 without anything or
 * while that screen is not the one seen. A sheet that covers the screen does not
 * count (`useSeen`): the message of what was done in it is then at its place at once.
 */
export function useToastRoom(height: number): void {
  const id = useId();
  const keep = useContext(RoomContext);
  useEffect(() => {
    keep(id, height);
    return () => keep(id, 0);
  }, [id, keep, height]);
}

type Shown = Toast & {
  key: number;
  /** Another one was there: it takes its place at once. */
  replaces: boolean;
  /** Its time is over: it goes down, and does nothing more. */
  leaves: boolean;
};

/**
 * The message of an action (edition-redesign design D10), above every screen: one at a time, the
 * newest replacing the former, whose « Annuler » is then lost, as in Mail; announced to VoiceOver. It goes
 * down as it came up (fluid-changes design D5).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null);
  /** The one that can still be answered: from the moment it leaves, none. */
  const live = useRef<Toast | null>(null);
  /** What each screen asks to keep free; none asks for 0. */
  const [rooms, setRooms] = useState<ReadonlyMap<string, number>>(new Map());
  const keepRoom = useCallback(
    (id: string, height: number) =>
      setRooms((before) => {
        if ((before.get(id) ?? 0) === height) {
          return before;
        }
        const next = new Map(before);
        if (height === 0) {
          next.delete(id);
        } else {
          next.set(id, height);
        }
        return next;
      }),
    [],
  );
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const count = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const leave = useCallback(() => {
    clearTimeout(timer.current);
    live.current = null;
    setShown((before) => before && { ...before, leaves: true });
  }, []);

  const show = useCallback(
    (toast: Toast) => {
      count.current += 1;
      const key = count.current;
      clearTimeout(timer.current);
      live.current = toast;
      setShown((before) => ({ ...toast, key, replaces: before !== null, leaves: false }));
      AccessibilityInfo.announceForAccessibility(toast.text);
      const hideAfter = (ms: number) => {
        // A newer message has its own timer.
        if (count.current === key) {
          clearTimeout(timer.current);
          timer.current = setTimeout(leave, ms);
        }
      };
      hideAfter(SHOWN_MS);
      AccessibilityInfo.isScreenReaderEnabled().then(
        (running) => {
          if (running) {
            hideAfter(SHOWN_WITH_VOICEOVER_MS);
          }
        },
        () => undefined,
      );
    },
    [leave],
  );

  const takeBack = useCallback(
    (about: string) => {
      if (live.current?.about === about) {
        leave();
      }
    },
    [leave],
  );

  const undo = useCallback(() => {
    const toast = live.current;
    leave();
    toast?.undo?.();
  }, [leave]);

  return (
    <ShowContext.Provider value={show}>
      <BackContext.Provider value={takeBack}>
        <RoomContext.Provider value={keepRoom}>
          <View style={styles.fill}>
            {children}
            {shown === null ? null : (
              <ToastView
                key={shown.key}
                toast={shown}
                room={Math.max(0, ...rooms.values())}
                onUndo={undo}
                onClose={leave}
                onGone={() => setShown((now) => (now?.key === shown.key ? null : now))}
              />
            )}
          </View>
        </RoomContext.Provider>
      </BackContext.Provider>
    </ShowContext.Provider>
  );
}

/** The height of a line, in sizes of its text, as iOS draws it. */
const LINE = 1.2;

/** How high a message of two lines is, for what must not be under it: few are longer. */
export function useToastHeight(): number {
  const { sizes, spacing, textSizes } = useTheme();
  const { fontScale } = useWindowDimensions();
  return Math.max(sizes.target, 2 * LINE * textSizes.callout * fontScale + 2 * spacing.xs);
}

type ViewProps = {
  toast: Shown;
  /** The height it leaves free under it (`useToastRoom`). */
  room: number;
  onUndo: () => void;
  onClose: () => void;
  /** It is out of sight. */
  onGone: () => void;
};

function ToastView({ toast, room, onUndo, onClose, onGone }: ViewProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  // Outside a provider (a test of one component), the screen has no inset.
  const { top, bottom } = useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 0 };
  const tabs = useTabsHidden() ? 0 : theme.sizes.tabBar;
  const { undoAfter, replaces, leaves } = toast;
  const { height: window } = useWindowDimensions();
  const under = bottom + tabs + theme.spacing.sm;
  // From under the edge of the screen and back, never fading: a message half seen is not read.
  const message = useRef<ViewInstance>(null);
  const down = useSharedValue(reducedMotion || replaces ? 0 : window);
  useLayoutEffect(() => {
    if (reducedMotion) {
      down.set(0);
      if (leaves) {
        onGone();
      }
      return;
    }
    const out = (message.current?.getBoundingClientRect().height ?? 0) + room + under;
    if (leaves) {
      down.set(
        withTiming(out, timingOf('leave'), (finished) => {
          if (finished) {
            scheduleOnRN(onGone);
          }
        }),
      );
    } else if (down.get() > 0) {
      down.set(out);
      down.set(withTiming(0, timingOf('enter')));
    }
    // Once for each way: what floats under it, or another `onGone`, does not start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaves, reducedMotion]);
  const moving = useAnimatedStyle(() => ({ transform: [{ translateY: down.get() }] }));
  const [waits, setWaits] = useState(undoAfter !== undefined);
  useEffect(() => {
    if (undoAfter === undefined) {
      return;
    }
    const timer = setTimeout(() => setWaits(false), undoAfter);
    return () => clearTimeout(timer);
  }, [undoAfter]);

  return (
    <View
      testID="toast"
      pointerEvents={leaves ? 'none' : 'box-none'}
      accessibilityElementsHidden={leaves}
      style={[
        styles.place,
        {
          paddingHorizontal: theme.spacing.lg,
          top,
          bottom: under,
        },
      ]}
    >
      <Animated.View
        ref={message}
        testID="toast-message"
        onTouchEnd={toast.closesOnTouch ? onClose : undefined}
        style={[
          styles.toast,
          {
            gap: theme.spacing.md,
            minHeight: theme.sizes.target,
            paddingLeft: theme.spacing.lg,
            paddingRight: toast.undo === undefined ? theme.spacing.lg : theme.spacing.xs,
            paddingVertical: theme.spacing.xs,
            borderRadius: theme.radius.card,
            // The text of the screen, as a dark bar in light and a light one in dark.
            backgroundColor: theme.colors.text,
          },
          moving,
        ]}
      >
        <ThemedText size="callout" style={[styles.text, { color: theme.colors.surface }]}>
          {toast.text}
        </ThemedText>
        {toast.undo === undefined ? null : (
          <Pressable
            accessibilityRole="button"
            // The message then takes the touch, and does nothing.
            pointerEvents={waits ? 'none' : 'auto'}
            onPress={onUndo}
            style={({ pressed }) => [
              styles.undo,
              {
                minHeight: theme.sizes.target,
                minWidth: theme.sizes.target,
                paddingHorizontal: theme.spacing.md,
                opacity: pressed ? 0.6 : 1,
              },
            ]}
          >
            <ThemedText size="callout" weight="semibold" style={{ color: theme.colors.background }}>
              {UNDO}
            </ThemedText>
          </Pressable>
        )}
      </Animated.View>
      {/* A message too tall for both, at the largest text sizes, takes it back: it stays whole. */}
      <View testID="toast-room" pointerEvents="none" style={[styles.room, { height: room }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  place: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    left: 0,
    position: 'absolute',
    right: 0,
  },
  toast: {
    alignItems: 'center',
    flexDirection: 'row',
    maxWidth: '100%',
  },
  room: {
    flexShrink: 1,
  },
  text: {
    flexShrink: 1,
  },
  undo: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
