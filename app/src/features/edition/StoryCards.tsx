import { Stack, useRouter, type NativeStackHeaderItemButton } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from 'react';
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';

import {
  markedStory,
  stateOf,
  useStoryMarks,
  type ShownEdition,
} from '@/features/offline/useEditions';
import { useKeptPages } from '@/features/offline/useKept';
import { useBarHeight } from '@/ui/glass/measures';
import { PageFade } from '@/ui/glass/PageFade';
import { headerIcon } from '@/ui/headerIcon';
import { centreOf, placeOf } from '@/ui/motion/drawnPages';
import { useStackNavigation } from '@/ui/stackNavigation';
import { useAccessibilityTextSize } from '@/ui/textScale';
import type { Theme } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';
import { focusLater } from '@/ui/useFocusWhen';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { layOf, passedBetween, walkAt } from './cards';
import { storyOfKey } from './navigation';
import type { EditionStory } from './stories';
import type { StoryAction } from './storyActions';
import { CardPlace, StoryCard } from './StoryCard';
import { StoryPager } from './StoryPager';
import { controlLabel, storyTexts } from './texts';
import { useStoryActions, type StoryActions } from './useStoryActions';

/** The longest the neighbours wait (ms): iOS may never tell that the screen is open. */
const LONGEST_MS = 1_500;

type Props = {
  shown: ShownEdition;
  /** The events that have a card (`storyKey`), in order; the same ones as long as it is mounted. */
  cards: readonly string[];
  /** The event in the route, one of them. */
  storyKey: string;
  /** The copy read is the latest: whether an event is read can be trusted. */
  settled: boolean;
  /** They took the place of others while the screen was open, and VoiceOver was on one of those. */
  again: boolean;
  /** The events stopped at or passed before the copy was read: kept by the screen, for the next cards. */
  waitingRef: RefObject<Waiting>;
};

/**
 * Events that wait to be marked read, and the edition they are of: one made again may give its events
 * the identifiers of the ones before.
 */
export type Waiting = { madeAt: string; keys: readonly string[] };

/** What waits of this edition: what waits of another is dropped. */
const waitedOf = (waiting: Waiting, madeAt: string) =>
  waiting.madeAt === madeAt ? waiting.keys : [];

/** Where the cards stopped: the last one, and the events stopped at or passed on the way. */
type Stops = { card: number; passed: readonly string[] };

/**
 * The events of an edition, as cards side by side (RG-122, RG-123, news-cards design D1 to D5, D14). The
 * one **in front** is the nearest to its place: the bars act on it, a finger and VoiceOver reach it. The
 * one **stopped** at is where iOS tells that the cards rest: the route names it, and the events since the
 * last stop are read. Three cards at most are drawn whole, only the one touched while the screen opens.
 */
export function StoryCards({
  shown,
  cards: keys,
  storyKey: key,
  settled,
  again,
  waitingRef,
}: Props) {
  const { edition, states } = shown;
  const theme = useTheme();
  const router = useRouter();
  const navigation = useStackNavigation<{ story: { story: string } }>();
  const { width } = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const reducedMotion = useReducedMotion();
  const headerHeight = useHeaderHeight();
  const [pagerHeight, setPagerHeight] = useBarHeight();
  const pages = useKeptPages(edition);
  // The same one from a drawing to the next: the empty places are not drawn again (`CardPlace`).
  const lay = useMemo(
    () => layOf(width, { spacing: theme.spacing, large }),
    [large, theme.spacing, width],
  );
  const { interval } = lay;
  // Read again with the copy, which gives other objects for the same events.
  const cards = useMemo(
    () => keys.flatMap((one) => storyOfKey(edition, one) ?? []),
    [edition, keys],
  );
  const last = cards.length - 1;

  const pager = useRef<ScrollViewInstance>(null);
  const title = useRef<ViewInstance>(null);
  const [opened] = useState(() => ({ card: Math.max(keys.indexOf(key), 0), interval }));
  // Given to iOS with the first drawing, and never changed after, which would scroll there again.
  const [opensAt] = useState(() => ({ x: opened.card * interval, y: 0 }));
  const [front, setFront] = useState(opened.card);
  /** Where the cards are, half way when they are between two. */
  const [place, setPlace] = useState(opened.card);
  const [stops, setStops] = useState<Stops>({ card: opened.card, passed: [key] });
  /** The last card put in front without a movement, and for which width. */
  const [put, setPut] = useState(opened);
  const [open, setOpen] = useOpen();

  /** `jumped`: the cards between are not passed. */
  const stopAt = (card: number, jumped = false) => {
    setFront(card);
    setPlace(card);
    setStops((was) => {
      if (was.card === card) {
        return was;
      }
      const passed = jumped ? [card] : passedBetween(was.card, card);
      return { card, passed: [...was.passed, ...keysAt(keys, passed)] };
    });
  };

  const [named, setNamed] = useState(key);
  if (named !== key) {
    // Set while drawing, as React advises for a value that follows a prop.
    setNamed(key);
    const asked = keys.indexOf(key);
    if (asked !== -1 && asked !== stops.card) {
      // The cards did not tell the route: a link did.
      stopAt(asked, true);
      setPut({ card: asked, interval });
    }
  }
  if (put.interval !== interval) {
    setPut({ card: stops.card, interval });
  }
  useEffect(() => {
    if (put !== opened) {
      pager.current?.scrollTo({ x: put.card * put.interval, animated: false });
    }
  }, [opened, put]);

  const stoppedKey = keys[stops.card];
  useEffect(() => {
    // Its own route: iOS may tell the stop once another screen is over this one.
    if (stoppedKey !== undefined && stoppedKey !== key) {
      navigation.setParams({ story: stoppedKey });
    }
  }, [key, navigation, stoppedKey]);
  // Also after a swipe: VoiceOver was on a card that has just been hidden.
  useEffect(
    () => (stops.passed.length === 1 && !again ? undefined : focusLater(() => title.current)),
    [again, stops],
  );
  useReadWhenPassed({
    shown,
    settled,
    passed: stops.passed,
    ahead: keysAt(keys, passedBetween(stops.card, front)),
    waitingRef,
  });

  const bring = (card: number) => {
    setOpen(true);
    if (reducedMotion) {
      stopAt(card);
      setPut({ card, interval });
      return;
    }
    pager.current?.scrollTo({ x: card * interval, animated: true });
  };

  type Scrolled = NativeSyntheticEvent<NativeScrollEvent>;
  const positionOf = ({ nativeEvent }: Scrolled) =>
    Math.min(Math.max(nativeEvent.contentOffset.x / interval, 0), last);
  const follow = (event: Scrolled) => {
    const position = positionOf(event);
    setFront(Math.round(position));
    setPlace(placeOf(position));
  };
  const stop = (event: Scrolled) => stopAt(Math.round(positionOf(event)));
  const letGo = (event: Scrolled) => {
    const { contentOffset, targetContentOffset } = event.nativeEvent;
    // Let go at its place, a card has no momentum, whose end iOS would tell.
    if (
      targetContentOffset !== undefined &&
      Math.abs(targetContentOffset.x - contentOffset.x) < 1
    ) {
      stop(event);
    }
  };

  const story = cards[front]!;
  const { actions, run } = useStoryActions({
    story,
    edition,
    state: stateOf(states, story),
    pages,
    onDismissed: () => router.back(),
  });
  const toggle = actions.find((action) => action.key === 'read' || action.key === 'unread');
  const dismiss = actions.find((action) => action.key === 'dismiss');
  const walk = walkAt(cards, front);
  const ways = [
    ...(walk.next === null
      ? []
      : [{ key: 'next', title: storyTexts.next, onPress: () => bring(front + 1) }]),
    ...(walk.previous === null
      ? []
      : [{ key: 'previous', title: storyTexts.previous, onPress: () => bring(front - 1) }]),
  ];
  // At rest on a card, the edge of both its neighbours shows.
  const centre = Number.isInteger(place) ? place : centreOf(stops.card, place);
  const isWhole = (card: number) => (open ? Math.abs(card - centre) <= 1 : card === centre);

  return (
    <>
      <Stack.Screen
        options={{
          unstable_headerRightItems: () =>
            toggle === undefined ? [] : [readItem(theme, toggle, story, run)],
        }}
      />
      <ScrollView
        ref={pager}
        testID="story-cards"
        horizontal
        snapToInterval={interval}
        disableIntervalMomentum
        decelerationRate="fast"
        directionalLockEnabled
        contentInsetAdjustmentBehavior="never"
        scrollsToTop={false}
        showsHorizontalScrollIndicator={false}
        contentOffset={opensAt}
        onTouchStart={() => setOpen(true)}
        onScroll={follow}
        scrollEventThrottle={16}
        onScrollEndDrag={letGo}
        onMomentumScrollEnd={stop}
        // Clear of the left edge, where iOS goes back; the card before still shows its own.
        style={[styles.cards, { marginLeft: lay.start, marginTop: headerHeight }]}
        contentContainerStyle={{ paddingRight: lay.start }}
      >
        {cards.map((one, index) => (
          <CardPlace key={keys[index]} lay={lay} inFront={index === front}>
            {isWhole(index) ? (
              <StoryCard
                story={one}
                edition={edition}
                state={stateOf(states, one)}
                pages={pages}
                inFront={index === front}
                stopped={index === stops.card}
                actions={index === front ? ways : []}
                onDismiss={() => (dismiss === undefined ? undefined : void run(dismiss))}
                title={index === stops.card ? title : undefined}
                bottom={pagerHeight}
              />
            ) : null}
          </CardPlace>
        ))}
      </ScrollView>
      {/* After the scroll view, which the native screen looks for first; over what scrolls. */}
      <PageFade height={pagerHeight} />
      <StoryPager
        // Its place waits for the cards to stop; its buttons act on the one in front.
        walk={{ ...walk, place: stops.card + 1 }}
        onGo={(target) => bring(cards.indexOf(target))}
        height={pagerHeight}
        onHeight={setPagerHeight}
      />
    </>
  );
}

/** What names the events of these cards. */
const keysAt = (keys: readonly string[], cards: readonly number[]) =>
  cards.flatMap((card) => keys[card] ?? []);

/** Whether the screen is open, or a finger did not wait for it. */
function useOpen() {
  const navigation = useStackNavigation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) {
      return;
    }
    const longest = setTimeout(() => setOpen(true), LONGEST_MS);
    const stop = navigation.addListener('transitionEnd', ({ data }) => {
      if (!data.closing) {
        setOpen(true);
      }
    });
    return () => {
      clearTimeout(longest);
      stop();
    };
  }, [navigation, open]);
  return [open, setOpen] as const;
}

type Passing = Pick<Props, 'shown' | 'settled' | 'waitingRef'> & {
  /** Stopped at or passed, in order. */
  passed: readonly string[];
  /** From the last stop to the card in front, where the cards have not stopped yet. */
  ahead: readonly string[];
};

/**
 * Marks read the events stopped at or passed (RG-123, news-cards design D5), each once: « Marquer non
 * lue » then holds until its card is stopped at again, or passed. Only on what the copy says now, never
 * on an answer read before a mark: until then they wait, even when the cards are made again. Only what
 * is left at the closing, once a first mark is made, does not wait.
 */
function useReadWhenPassed({ shown, settled, passed, ahead, waitingRef }: Passing): void {
  const marks = useStoryMarks();
  const madeAt = shown.edition.made_at;
  /** How many of `passed` are done. */
  const done = useRef(0);
  const read = useEffectEvent((keys: readonly string[]) => {
    for (const key of new Set(keys)) {
      const story = storyOfKey(shown.edition, key);
      const marked = story === null ? null : markedStory(shown.edition, story);
      if (story !== null && marked !== null && !stateOf(shown.states, story).read) {
        // The bar keeps « Marquer lue » when the queue cannot be written.
        marks.setRead(marked, true).catch(() => undefined);
      }
    }
  });
  useEffect(() => {
    if (settled) {
      read([...waitedOf(waitingRef.current, madeAt), ...passed.slice(done.current)]);
      waitingRef.current = { madeAt, keys: [] };
      done.current = passed.length;
    }
  }, [madeAt, passed, settled, waitingRef]);

  // Closed before iOS tells that the cards stopped: the one in front counts as a stop.
  const leave = useEffectEvent(() => {
    const left = [...passed.slice(done.current), ...ahead];
    if (done.current > 0) {
      read(left);
    } else {
      waitingRef.current = { madeAt, keys: [...waitedOf(waitingRef.current, madeAt), ...left] };
    }
  });
  useEffect(() => () => leave(), []);
}

/**
 * The envelope at the right of the bar, as in Mail: « Marquer non lue » on a read event, « Marquer
 * lue » on an unread one, the same action, icon and words as the menu of its line. A native item,
 * which iOS keeps from scrolling the screen to its top when touched (conventions-app, « Routes et
 * navigation »). It changes the state without a message: the icon says it.
 */
function readItem(
  theme: Theme,
  toggle: StoryAction,
  story: EditionStory,
  run: StoryActions['run'],
): NativeStackHeaderItemButton {
  return headerIcon(theme, {
    label: controlLabel(toggle.title, story),
    icon: toggle.icon,
    onPress: () => void run(toggle, { quiet: true }),
  });
}

const styles = StyleSheet.create({
  cards: {
    flex: 1,
    overflow: 'visible',
  },
});
