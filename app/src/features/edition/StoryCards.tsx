import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { useSeen } from '@/features/navigation/useSeen';
import {
  markedStory,
  stateOf,
  useStoryMarks,
  type ShownEdition,
} from '@/features/offline/useEditions';
import { useKeptPages } from '@/features/offline/useKept';
import { useBarHeight } from '@/ui/glass/measures';
import { PageFade } from '@/ui/glass/PageFade';
import { tick } from '@/ui/haptics';
import { centreOf, placeOf } from '@/ui/motion/drawnPages';
import { useFollowedCards } from '@/ui/motion/useCardPlace';
import { KEEPS } from '@/ui/motion/useCrossed';
import { useStackNavigation } from '@/ui/stackNavigation';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';
import { focusLater } from '@/ui/useFocusWhen';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { ActionBar } from './ActionBar';
import { cardsAt } from './cardInFront';
import { headOf } from './cardLook';
import { CardPlace } from './CardPlace';
import { layOf, passedBetween } from './cards';
import { EndCard } from './EndCard';
import { sectionOf, storyOfKey } from './navigation';
import { StoryCard } from './StoryCard';
import { StoryPlace } from './StoryPlace';
import { useCardBar } from './useCardBar';

/** The longest one waits (ms) for what iOS may never tell: that the screen is open, that the cards stopped. */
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
  /** The event the screen opened on, whose line grew into its card; null when it is of another edition. */
  openedOn: string | null;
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

/** Where the cards last stopped, and the events stopped at or passed on the way. */
type Stops = { card: number; passed: readonly string[] };

/** The card that a control sent the cards to, and whether « Pas pour moi » did. */
type Sent = { card: number; dismissed: boolean };

/**
 * The events of an edition, as cards side by side, then its end (RG-122, RG-123, news-cards design D1 to
 * D8, D14). The one **in front** is the nearest to its place: the bars act on it, a finger and VoiceOver
 * reach it. The one **stopped** at is where iOS tells that the cards rest: the route names it, and the
 * events since the last stop are read. The last card is no event: it leaves the route as it is, and reads
 * nothing. Three cards at most are drawn whole, only the one touched while the screen opens. What moves
 * with the finger follows it on the UI thread, by `useFollowedCards` (D13).
 */
export function StoryCards({
  shown,
  cards: keys,
  storyKey: key,
  settled,
  again,
  openedOn,
  waitingRef,
}: Props) {
  const { edition, states } = shown;
  const theme = useTheme();
  const navigation = useStackNavigation<{ story: { story: string } }>();
  const { width } = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const reducedMotion = useReducedMotion();
  const headerHeight = useHeaderHeight();
  const [barHeight, setBarHeight] = useBarHeight();
  const seen = useSeen();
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
  /** The last card, after the events. */
  const end = cards.length;

  const pager = useRef<ScrollViewInstance>(null);
  const title = useRef<ViewInstance>(null);
  const [opened] = useState(() => ({ card: Math.max(keys.indexOf(key), 0), interval }));
  // Given to iOS with the first drawing, and never changed after, which would scroll there again.
  const [opensAt] = useState(() => ({ x: opened.card * interval, y: 0 }));
  const { ref, place: moving } = useFollowedCards(pager, {
    first: opened.card,
    last: end,
    interval,
  });
  const [front, setFront] = useState(opened.card);
  /** Where the cards are, half way when they are between two. */
  const [place, setPlace] = useState(opened.card);
  const [opening] = useState<Stops>({ card: opened.card, passed: [key] });
  const [stops, setStops] = useState(opening);
  /** The last card put in front without a movement, and for which width. */
  const [put, setPut] = useState(opened);
  /** Until the cards stop, a finger takes them, or `LONGEST_MS`. */
  const [sent, setSent] = useState<Sent | null>(null);
  const [open, setOpen] = useOpen();
  /** Whether a finger moves the cards, or did last; and the last one that was felt in front. */
  const byFinger = useRef(false);
  const felt = useRef(opened.card);

  /** `jumped`: the cards between are not passed. */
  const stopAt = (card: number, jumped = false) => {
    setFront(card);
    setPlace(card);
    setSent(null);
    setStops((was) => {
      if (was.card === card) {
        return was;
      }
      const passed = jumped ? [card] : passedBetween(was.card, card);
      return { card, passed: [...was.passed, ...keysAt(keys, passed)] };
    });
  };

  /** Puts a card in front at once; those between are not passed. */
  const jumpTo = (card: number) => {
    stopAt(card, true);
    setPut({ card, interval });
  };

  const [named, setNamed] = useState(key);
  if (named !== key) {
    // Set while drawing, as React advises for a value that follows a prop.
    setNamed(key);
    const asked = keys.indexOf(key);
    if (asked !== -1 && asked !== stops.card) {
      // The cards did not tell the route: a link did.
      jumpTo(asked);
    }
  }
  if (put.interval !== interval) {
    setPut({ card: stops.card, interval });
  }
  useEffect(() => {
    if (put !== opened) {
      byFinger.current = false;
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
  const frontKey = keys[front];
  useEffect(() => {
    cardsAt(edition.made_at, { front: frontKey ?? null, stopped: stoppedKey ?? null });
  }, [edition.made_at, frontKey, stoppedKey]);
  // Also after a swipe: VoiceOver was on a card that has just been hidden.
  useEffect(
    () => (stops === opening && !again ? undefined : focusLater(() => title.current)),
    [again, opening, stops],
  );
  useReadWhenPassed({
    shown,
    settled,
    passed: stops.passed,
    ahead: keysAt(keys, passedBetween(stops.card, front)),
    waitingRef,
  });

  useEffect(() => {
    if (sent === null) {
      return;
    }
    const longest = setTimeout(() => setSent(null), LONGEST_MS);
    return () => clearTimeout(longest);
  }, [sent]);
  const bring = (card: number, dismissed = false) => {
    setOpen(true);
    if (reducedMotion) {
      stopAt(card);
      setPut({ card, interval });
      return;
    }
    byFinger.current = false;
    setSent({ card, dismissed });
    pager.current?.scrollTo({ x: card * interval, animated: true });
  };
  /** From the card already asked for, when the cards are on their way to it. */
  const step = (by: 1 | -1) => {
    const card = (sent?.card ?? front) + by;
    if (card >= 0 && card <= end) {
      bring(card);
    }
  };

  type Scrolled = NativeSyntheticEvent<NativeScrollEvent>;
  const positionOf = ({ nativeEvent }: Scrolled) =>
    Math.min(Math.max(nativeEvent.contentOffset.x / interval, 0), end);
  const follow = (event: Scrolled) => {
    const position = positionOf(event);
    const nearest = Math.round(position);
    setFront(nearest);
    setPlace(placeOf(position));
    // A little past half way: a finger that trembles there feels it once.
    if (nearest !== felt.current && Math.abs(position - nearest) <= 0.5 - KEEPS / interval) {
      felt.current = nearest;
      if (byFinger.current) {
        tick();
      }
    }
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

  // At the accessibility text sizes the actions are in the card, which keeps them until it has left.
  // Under the last card, where there is nothing to do, the bar goes down with those of the last event.
  const acted = Math.min(large ? stops.card : front, end - 1);
  const gone = front === end;
  const { actions, acting, toldOf, choose } = useCardBar({
    shown,
    pages,
    story: cards[acted]!,
    storyKey: keys[acted]!,
    stopped: acted === stops.card,
    waits: sent?.dismissed === true && stops.card !== sent.card,
    onDismissed: () => bring(acted + 1, true),
    onUndone: (undone) => {
      const card = keys.indexOf(undone);
      if (card !== -1) {
        jumpTo(card);
      }
    },
  });
  const bar = (
    <ActionBar
      actions={actions}
      counts={acting.counts}
      onPress={(one) => void acting.press(one)}
      gone={gone}
      seen={seen}
      height={barHeight}
      onHeight={setBarHeight}
    />
  );
  // At rest on a card, the edge of both its neighbours shows.
  const centre = Number.isInteger(place) ? place : centreOf(stops.card, place);
  const isWhole = (card: number) => (open ? Math.abs(card - centre) <= 1 : card === centre);

  return (
    <>
      <StoryPlace card={stops.card} count={end} onStep={step} />
      <Animated.ScrollView
        ref={ref}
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
        onTouchStart={() => {
          setOpen(true);
          setSent(null);
        }}
        onScroll={follow}
        // At each image: the size of the cards follows the finger by these events.
        scrollEventThrottle={1}
        onScrollBeginDrag={() => {
          byFinger.current = true;
        }}
        onScrollEndDrag={letGo}
        onMomentumScrollEnd={stop}
        // Clear of the left edge, where iOS goes back; the card before still shows its own.
        style={[styles.cards, { marginLeft: lay.start, marginTop: headerHeight }]}
        contentContainerStyle={{ paddingRight: lay.start }}
      >
        {cards.map((one, index) => (
          <CardPlace
            key={keys[index]}
            lay={lay}
            place={moving}
            card={index}
            inFront={index === front}
            ground={headOf(sectionOf(edition, one))}
          >
            {isWhole(index) ? (
              <StoryCard
                story={one}
                edition={edition}
                state={stateOf(states, one)}
                pages={pages}
                opened={keys[index] === openedOn}
                // Not one drawn again once the screen is open, nor by cards that took the place of others.
                enters={index === opened.card && !open && !again && !stateOf(states, one).read}
                inFront={index === front}
                stopped={index === stops.card}
                place={moving}
                card={index}
                count={end}
                onStep={step}
                {...toldOf(one, keys[index]!)}
                onChoose={(named) => choose(keys[index]!, named)}
                title={index === stops.card ? title : undefined}
                bottom={large ? 0 : barHeight}
              >
                {large && index === acted ? bar : null}
              </StoryCard>
            ) : null}
          </CardPlace>
        ))}
        <CardPlace lay={lay} place={moving} card={end} inFront={gone} ground={null}>
          {isWhole(end) ? (
            <EndCard
              shown={shown}
              count={end}
              place={moving}
              inFront={gone}
              onStep={step}
              title={end === stops.card ? title : undefined}
            />
          ) : null}
        </CardPlace>
      </Animated.ScrollView>
      {/* After the scroll view, which the native screen looks for first; over what scrolls. */}
      {large ? null : (
        <>
          <PageFade height={barHeight} gone={gone} />
          {bar}
        </>
      )}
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
        // Its line keeps its dot when the queue cannot be written.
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

const styles = StyleSheet.create({
  cards: {
    flex: 1,
    overflow: 'visible',
  },
});
