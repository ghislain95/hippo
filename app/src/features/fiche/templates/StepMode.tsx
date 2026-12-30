import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type NativeTouchEvent,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { centreOf, inkedOf, placeOf, staysWhereLetGo } from '@/ui/motion/drawnPages';
import { Pressable } from '@/ui/motion/Pressable';
import { ProgressBar } from '@/ui/ProgressBar';
import { ModalStatusBar } from '@/ui/statusBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { Turned } from '@/ui/motion/Turned';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { focusLater } from '@/ui/useFocusWhen';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { stepModeTexts } from '../texts';
import { isSamePlace, placeAt, rankOf } from './stepPlace';
import { StepInkedContext } from './StepStroke';

/** The tag of the screen kept awake: only this mode holds it (design D2). */
const KEEP_AWAKE_TAG = 'hippo-cooking';

/** How long iOS says nothing of a pager stopped on its way (ms): it tells each image of one that moves. */
const STOPPED_MS = 200;

/** Of these fingers, those iOS still has: `touches` counts the whole screen, a button held included. */
const stillOn = (
  fingers: readonly NativeTouchEvent['identifier'][],
  { touches }: NativeTouchEvent,
) => fingers.filter((finger) => touches.some(({ identifier }) => identifier === finger));

/** A page of « Pas à pas », which knows nothing of what it follows (design D1). */
export type StepPage = {
  /** What it is, whatever comes above it: the mode stays on its page by it. */
  key: string;
  title: string;
  /** How many steps are reached on this page: none before the first, all of them after the last. */
  reached: number;
  draw: () => ReactNode;
};

type Content = {
  /** One at least. */
  pages: readonly StepPage[];
  /** The page it opens on; once open, the mode turns its pages itself and tells it by `onPage`. */
  at: number;
  onPage: (page: number) => void;
  /** « Fermer », with the page shown: `onPage` tells only the pages turned. */
  onClose: (page: number) => void;
  /** « Terminé », on the last page. */
  onDone: () => void;
};

type Props = Content & {
  visible: boolean;
};

/**
 * « Pas à pas » (RG-150, fiche-step-by-step design D1, D2): full screen, one page at a time, the
 * screen kept awake while it is shown. On iOS its content stays mounted until the modal is
 * dismissed, which may never be said: the screen is held and released by `visible`, and each opening
 * starts a new content on the page it is given.
 */
export function StepMode({ visible, onPage, ...content }: Props) {
  const [shown, setShown] = useState(visible);
  const [opening, setOpening] = useState(0);
  if (shown !== visible) {
    // Set while drawing, as React advises for a value that follows a prop: no stale page shows.
    setShown(visible);
    if (visible) {
      setOpening(opening + 1);
    }
  }

  useEffect(() => {
    if (!visible) {
      return undefined;
    }
    // A refusal only lets the screen sleep: the mode works without it, and nothing is logged.
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    };
  }, [visible]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      // Never asked by iOS of a full screen mode, which nothing pulls down.
      onRequestClose={() => content.onClose(content.at)}
    >
      <ModalStatusBar />
      <Pages
        key={opening}
        {...content}
        visible={visible}
        // Taken away, the pager still tells where it stops: the place left is already known.
        onPage={(page) => (visible ? onPage(page) : undefined)}
      />
    </Modal>
  );
}

function Pages({ visible, pages, at, onPage, onClose, onDone }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const large = useAccessibilityTextSize();
  const pager = useRef<ScrollViewInstance>(null);
  const title = useRef<ViewInstance>(null);
  const last = pages.length - 1;
  /** The page shown: what it is, and the rank it had when it was last drawn. */
  const [chosen, setChosen] = useState(() => ({ place: placeAt(pages, at), rank: at }));
  const page = chosen.place === null ? last : rankOf(chosen.place, pages);
  /** Where the pager is, behind the page asked while it moves. */
  const [place, setPlace] = useState(page);
  const [broughtTo, setBroughtTo] = useState<{ page: number } | null>(null);
  const now = placeAt(pages, page);
  const isMoved = page !== chosen.rank;
  if (now !== null && (isMoved || chosen.place === null || !isSamePlace(now, chosen.place))) {
    // Pages came or went, by an analysis or by the other iPhone: the one shown stays, or the next one
    // once it is gone, from now on.
    setChosen({ place: now, rank: page });
    if (isMoved) {
      setPlace(page);
      setBroughtTo({ page });
    }
  }
  /** The page the pager was asked to go to, until it is there or a finger takes it (steady-motion design D1). */
  const asked = useRef<number | null>(null);
  /** Where it was last told to be, in points. */
  const lastX = useRef(page * width);
  /** The fingers on the pages, whether they move them or not. */
  const held = useRef<readonly NativeTouchEvent['identifier'][]>([]);
  /** It may have stopped: this ends its turn, unless it moves meanwhile. */
  const stopped = useRef<ReturnType<typeof setTimeout> | null>(null);
  const forgetStop = () => {
    if (stopped.current !== null) {
      clearTimeout(stopped.current);
      stopped.current = null;
    }
  };
  const isAt = (one: number) => Math.abs(lastX.current - one * width) < 1;
  const goTo = (next: number, animated: boolean) => {
    forgetStop();
    asked.current = next;
    pager.current?.scrollTo({ x: next * width, animated });
    if (isAt(next)) {
      // iOS scrolls nothing to where the pager is, and tells no end; but one replaced may still go on.
      waitForStop();
    }
  };
  function waitForStop() {
    forgetStop();
    // A page does not leave from under a finger, nor in a mode taken away.
    if (held.current.length > 0 || !visible) {
      return;
    }
    stopped.current = setTimeout(() => {
      stopped.current = null;
      if (asked.current === null) {
        return;
      }
      if (isAt(asked.current)) {
        asked.current = null;
      } else {
        goTo(asked.current, !reducedMotion);
      }
    }, STOPPED_MS);
  }
  // Taken away, its content stays mounted.
  useEffect(() => (visible ? forgetStop : undefined), [visible]);
  const bring = useEffectEvent((next: number) => goTo(next, false));
  useEffect(() => {
    if (broughtTo !== null) {
      bring(broughtTo.page);
    }
  }, [broughtTo]);
  const centre = centreOf(page, Math.min(place, last));
  /** The pages whose stroke is drawn. */
  const [inked, setInked] = useState<readonly number[]>([page]);
  const nowInked = inkedOf(inked, page, place);
  if (nowInked !== inked) {
    setInked(nowInked);
  }
  // Given to iOS with the first drawing, so that the mode opens at its page; never changed after,
  // which would scroll there again.
  const [opensAt] = useState(() => ({ x: page * width, y: 0 }));
  /** How many times a button turned the page: a finger leaves the focus of VoiceOver to iOS. */
  const [turns, setTurns] = useState(0);
  useEffect(() => (turns === 0 ? undefined : focusLater(() => title.current)), [turns]);

  const shown = pages[page];
  const show = (next: number) => {
    if (next !== page) {
      setChosen({ place: placeAt(pages, next), rank: next });
      onPage(next);
    }
  };
  const turnTo = (next: number) => {
    show(next);
    setTurns(turns + 1);
    goTo(next, !reducedMotion);
  };
  const follow = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    lastX.current = nativeEvent.contentOffset.x;
    if (asked.current !== null && (stopped.current !== null || isAt(asked.current))) {
      waitForStop();
    }
    setPlace(placeOf(lastX.current / width));
  };
  /** It is where a finger has it: the page shown is the one there. */
  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    forgetStop();
    asked.current = null;
    follow(event);
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    show(Math.min(Math.max(next, 0), last));
  };
  const stop = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    follow(event);
    if (asked.current !== null && !isAt(asked.current)) {
      // Most often the end of a scroll that this turn has replaced: a page only passed on the way.
      waitForStop();
      return;
    }
    settle(event);
  };
  const laid = ({ nativeEvent }: GestureResponderEvent) => {
    forgetStop();
    held.current = [
      ...stillOn(held.current, nativeEvent),
      ...nativeEvent.changedTouches.map(({ identifier }) => identifier),
    ];
  };
  const lifted = ({ nativeEvent }: GestureResponderEvent) => {
    held.current = stillOn(held.current, nativeEvent);
    if (held.current.length === 0 && asked.current !== null) {
      // Laid without moving the pages, it may have stopped them.
      waitForStop();
    }
  };

  const steps = pages[last]?.reached ?? 0;
  const fill = large ? 'grow' : 'equal';
  return (
    <View
      testID="step-mode"
      style={[
        styles.screen,
        {
          paddingTop: insets.top,
          paddingBottom: insets.bottom + theme.spacing.lg,
          backgroundColor: theme.colors.background,
        },
      ]}
    >
      <View style={[large ? null : styles.header, { paddingHorizontal: theme.spacing.lg }]}>
        <View style={large ? styles.above : styles.side}>
          <Pressable
            accessibilityRole="button"
            onPress={() => onClose(page)}
            drop={null}
            style={({ pressed }) => [
              styles.close,
              { minHeight: theme.sizes.target, opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <ThemedText color="accent">{stepModeTexts.close}</ThemedText>
          </Pressable>
        </View>
        <View
          ref={title}
          accessible
          accessibilityRole="header"
          accessibilityLabel={shown?.title}
          style={styles.title}
        >
          <Turned face={shown?.title ?? ''} style={styles.titleTurned}>
            <ThemedText weight="semibold" style={styles.titleText}>
              {shown?.title}
            </ThemedText>
          </Turned>
        </View>
        {large ? null : <View style={styles.side} />}
      </View>
      <View
        testID="step-line"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{ paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm }}
      >
        <ProgressBar
          percent={steps === 0 ? 0 : ((shown?.reached ?? 0) / steps) * 100}
          colour={theme.colors.accent}
          height="bar"
          moves
        />
      </View>
      <ScrollView
        ref={pager}
        testID="step-pages"
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentOffset={opensAt}
        onScroll={follow}
        scrollEventThrottle={16}
        onTouchStart={laid}
        onTouchEnd={lifted}
        onTouchCancel={lifted}
        // A page taken again before it stops: iOS tells no end of that momentum.
        onScrollBeginDrag={settle}
        onScrollEndDrag={(event) =>
          staysWhereLetGo(event.nativeEvent) ? settle(event) : undefined
        }
        onMomentumScrollEnd={stop}
        style={styles.pages}
      >
        {pages.map(({ key, draw }, index) =>
          Math.abs(index - centre) > 1 ? (
            // Its place is kept: the pages drawn are where a finger looks for them.
            <View key={key} testID="step-place" style={{ width }} />
          ) : (
            // Only the page shown is read by VoiceOver: the others are off screen.
            <ScrollView
              key={key}
              testID="step-page"
              importantForAccessibility={index === page ? 'auto' : 'no-hide-descendants'}
              accessibilityElementsHidden={index !== page}
              style={{ width }}
              contentContainerStyle={{
                gap: theme.spacing.lg,
                paddingHorizontal: theme.spacing.xl,
                paddingVertical: theme.spacing.xl,
              }}
            >
              <StepInkedContext.Provider value={inked.includes(index)}>
                {draw()}
              </StepInkedContext.Provider>
              {large ? <Awake /> : null}
            </ScrollView>
          ),
        )}
      </ScrollView>
      {large ? null : (
        <View style={{ paddingBottom: theme.spacing.sm, paddingHorizontal: theme.spacing.lg }}>
          <Awake />
        </View>
      )}
      <View
        testID="step-buttons"
        style={[
          styles.buttons,
          {
            columnGap: theme.spacing.md,
            flexWrap: large ? 'wrap' : 'nowrap',
            paddingHorizontal: theme.spacing.lg,
          },
        ]}
      >
        {page === 0 ? null : (
          <Button
            label={stepModeTexts.previous}
            iconAlone={large ? 'chevron.left' : undefined}
            kind="secondary"
            fill={fill}
            onPress={() => turnTo(page - 1)}
          />
        )}
        {page === last ? (
          <Button label={stepModeTexts.done} fill={fill} onPress={onDone} />
        ) : (
          <Button label={stepModeTexts.next} fill={fill} onPress={() => turnTo(page + 1)} />
        )}
      </View>
    </View>
  );
}

/**
 * « L'écran reste allumé »: always there above the buttons, and at the end of each page at the
 * accessibility text sizes, where its two lines took the place of the step.
 */
function Awake() {
  const theme = useTheme();
  return (
    <View style={[styles.awake, { gap: theme.spacing.xs }]}>
      <Icon name="sun.max" size="caption" />
      <ThemedText size="caption" color="textMuted" style={styles.awakeText}>
        {stepModeTexts.awake}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  side: {
    flex: 1,
    alignItems: 'flex-start',
  },
  above: {
    alignItems: 'flex-start',
  },
  close: {
    justifyContent: 'center',
  },
  title: {
    flexShrink: 1,
  },
  titleTurned: {
    alignItems: 'center',
  },
  titleText: {
    textAlign: 'center',
  },
  pages: {
    flex: 1,
  },
  awake: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  awakeText: {
    flexShrink: 1,
  },
  buttons: {
    flexDirection: 'row',
  },
});
