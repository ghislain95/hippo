import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';

import { tick } from '@/ui/haptics';
import { ThemedText } from '@/ui/ThemedText';
import type { TextColorName } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { CARD_PAN, tiltOf } from './cardPan';
import { movements, throwSpring, timingOf } from './movements';
import type { ScrollPosition } from './scroll';
import { useCardPan } from './useCardPan';

/** The next card, behind: its size, and how much of it shows under the card in front, in points. */
const BEHIND = { scale: 0.95, peek: 12 };
/** How far a card without a goal goes, in widths of the screen: out of it, however it is turned. */
const OUT = 1.15;
/** From this share of its way on, a card that goes into its goal fades: it is there by then. */
const FADES_FROM = 0.85;
/** How much a word is seen just before the third; past it, whole. */
const NEARLY = 0.9;

const [leaving, entering, fading] = [timingOf('leave'), timingOf('enter'), timingOf('fade')];

/**
 * Where a card passed ends, from its place at the top of the screen: how far its top centre goes, in
 * points, and the size it ends at.
 */
export type CardGoal = { x: number; y: number; scale: number };

/** The place of the deck in what scrolls, and its size: zero until it is measured. */
export type DeckBox = { y: number; width: number; height: number };
export const NOT_MEASURED: DeckBox = { y: 0, width: 0, height: 0 };

type Side = { word: string; color: TextColorName };

/** What each side does; null where the card does not go. */
export type Sides = { right: Side; left: Side | null };

type Props<Card extends { key: string }> = {
  /** Every card, in order. The same array as long as they are the same cards. */
  cards: readonly Card[];
  /** The place of the card shown, from 0; the end after them all. */
  front: number;
  /** How far the scroll view around the deck is scrolled. */
  position: ScrollPosition;
  /** What covers the top of that scroll view: at its top, its position is minus this. */
  topInset: number;
  /** The place of the deck, kept by the screen, which `goalOf` may need. */
  box: DeckBox;
  onBox: (box: DeckBox) => void;
  sidesOf: (card: Card) => Sides;
  /** Where a card passed goes; null: out of the screen by the right. */
  goalOf: (card: Card) => CardGoal | null;
  /** The card was let go to a side. It is shown until `front` changes. */
  onRight: (card: Card) => void;
  onLeft: (card: Card) => void;
  /** A finger is laid on the card in front, whatever it does next: scroll, press or take it. */
  onTouch: (card: Card) => void;
  /**
   * The card would go to its goal, let go now, or is on its way there (true); it came back, or it is
   * gone (false).
   */
  onAim: (card: Card, aims: boolean) => void;
  /** A card. `takesFocus`: it just took the place of another, and VoiceOver goes to it. */
  renderCard: (card: Card, takesFocus: boolean) => ReactNode;
  /** In place of a card, after the last one. */
  renderEnd: (takesFocus: boolean) => ReactElement;
};

type Shown<Card> = {
  cards: readonly Card[];
  front: number;
  /** The place of the card on its way out; null when none is. */
  leaving: number | null;
  /** The card in front came back, and is on its way. */
  returning: boolean;
  /** Another card was shown before. */
  changed: boolean;
};

type Role = 'front' | 'next' | 'leaving';

/**
 * Cards shown one at a time, over the next one (review-deck design D8, D9, D12). The one in front
 * follows a finger sideways; passed, it leaves over the next one, which is in its place and usable at
 * once. Three are drawn at most: the one in front, the next, the one leaving. Each keeps its view
 * from one to the other. With reduced motion, a card fades where it is.
 */
export function CardDeck<Card extends { key: string }>({
  cards,
  front,
  position,
  topInset,
  box,
  onBox,
  sidesOf,
  goalOf,
  onRight,
  onLeft,
  onTouch,
  onAim,
  renderCard,
  renderEnd,
}: Props<Card>) {
  const reducedMotion = useReducedMotion();
  /** How much of its way to its place the next card has done, under a finger that takes the first. */
  const lift = useSharedValue(0);
  const [shown, setShown] = useState<Shown<Card>>({
    cards,
    front,
    leaving: null,
    returning: false,
    changed: false,
  });
  // Set while drawing, as React advises: the card that leaves is never missing for a moment.
  if (shown.cards !== cards) {
    setShown({ cards, front, leaving: null, returning: false, changed: false });
  } else if (shown.front !== front) {
    const passed = front > shown.front;
    setShown({
      cards,
      front,
      leaving: passed ? front - 1 : null,
      returning: !passed,
      changed: true,
    });
  }

  // By the clock, not by the end of a movement: whatever stops one, no card stays over the others.
  useEffect(() => {
    if (shown.leaving === null && !shown.returning) {
      return;
    }
    const done = setTimeout(
      () => setShown((now) => ({ ...now, leaving: null, returning: false })),
      movements[reducedMotion ? 'fade' : 'leave'].duration,
    );
    return () => clearTimeout(done);
  }, [reducedMotion, shown]);

  const roles: [number | null, Role][] = [
    [front + 1, 'next'],
    [front, 'front'],
    [shown.leaving, 'leaving'],
  ];
  return (
    <View
      testID="card-deck"
      style={styles.deck}
      onLayout={({ nativeEvent: { layout } }) =>
        onBox({ y: layout.y, width: layout.width, height: layout.height })
      }
    >
      {front === cards.length ? renderEnd(shown.changed) : null}
      {/* The first drawn is the lowest: a card never changes its place among the others. */}
      {roles.map(([index, role]) => {
        const card = index === null ? undefined : cards[index];
        return card === undefined ? null : (
          <DeckSlot
            key={card.key}
            name={card.key}
            role={role}
            returning={shown.returning}
            reducedMotion={reducedMotion}
            box={box}
            position={position}
            topInset={topInset}
            sides={sidesOf(card)}
            goal={goalOf(card)}
            lift={lift}
            onRight={() => onRight(card)}
            onLeft={() => onLeft(card)}
            onTouch={() => onTouch(card)}
            onAim={(aims) => onAim(card, aims)}
          >
            {renderCard(card, role === 'front' && shown.changed)}
          </DeckSlot>
        );
      })}
    </View>
  );
}

type SlotProps = {
  name: string;
  role: Role;
  returning: boolean;
  reducedMotion: boolean;
  box: DeckBox;
  position: ScrollPosition;
  topInset: number;
  sides: Sides;
  goal: CardGoal | null;
  /** The one of the deck: written by the card in front, read by the next. */
  lift: SharedValue<number>;
  onRight: () => void;
  onLeft: () => void;
  onTouch: () => void;
  onAim: (aims: boolean) => void;
  children: ReactNode;
};

/** One card and where it is: behind, in front, under the finger, on its way out or back. */
function DeckSlot({
  name,
  role,
  returning,
  reducedMotion,
  box,
  position,
  topInset,
  sides,
  goal,
  lift,
  onRight,
  onLeft,
  onTouch,
  onAim,
  children,
}: SlotProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { x: goalX, y: goalY, scale: goalScale } = goal ?? { x: width * OUT, y: 0, scale: 1 };
  const hasGoal = goal !== null;
  const fades = hasGoal || reducedMotion;
  const back = role === 'front' && returning;

  /** How far it is from its place, and how far on its way out, from 0 to 1. */
  const x = useSharedValue(back && !reducedMotion ? goalX : 0);
  const y = useSharedValue(back && !reducedMotion ? goalY : 0);
  const gone = useSharedValue(back ? 1 : 0);
  /** The push of the finger that threw it, lost little by little on its way. */
  const push = useSharedValue(0);
  /** 0 in front, 1 behind, where a new one comes from further; always 0 with reduced motion. */
  const depth = useSharedValue(role === 'next' && !reducedMotion ? 2 : 0);
  /** How much lower the next card is drawn, for its edge to show. */
  const drop = useSharedValue(BEHIND.peek);
  const pull = useSharedValue(0);
  const grip = useSharedValue<{ x: number; y: number } | null>(null);
  /** Where the screen was scrolled when it left: it stays there for the eye. Null in its place. */
  const leftAt = useSharedValue<number | null>(null);

  const third = width * CARD_PAN.share;
  /**
   * Sends it away: at the speed of the finger that threw it, or by its button (null). `at`: where the
   * screen is scrolled.
   */
  const leave = useCallback(
    (speed: number | null, at: number) => {
      'worklet';
      leftAt.set(at);
      if (speed !== null) {
        pull.set(Math.max(pull.get(), third));
      }
      if (reducedMotion) {
        gone.set(withTiming(1, fading));
        return;
      }
      depth.set(withTiming(0, entering));
      if (speed !== null) {
        lift.set(withTiming(1, entering));
      }
      if (speed !== null && !hasGoal) {
        x.set(withSpring(goalX, { ...throwSpring, velocity: speed }));
        gone.set(withSpring(1, throwSpring));
        return;
      }
      if (speed !== null) {
        // A tile may be on the other side: the push goes on by itself, and the way to the tile wins.
        push.set(withDecay({ velocity: speed }));
      }
      x.set(withTiming(goalX, leaving));
      // A goal is told from the top of the screen; without one, it leaves at the height it is.
      y.set(withTiming(hasGoal ? goalY + at + topInset : 0, leaving));
      gone.set(withTiming(1, leaving));
    },
    [
      depth,
      goalX,
      goalY,
      gone,
      hasGoal,
      leftAt,
      lift,
      pull,
      push,
      reducedMotion,
      third,
      topInset,
      x,
      y,
    ],
  );

  /**
   * Takes it to its place, in front or behind, from wherever it is. `again`: it was in front already,
   * and the next card goes back behind it.
   */
  const settle = useCallback(
    (behind: boolean, again: boolean) => {
      'worklet';
      const at = leftAt.get();
      if (at !== null) {
        y.set(y.get() + position.get() - at);
        leftAt.set(null);
      }
      x.set(x.get() + push.get() * (1 - gone.get()));
      push.set(0);
      if (!behind) {
        // What it did of its way under the finger is done; the card now behind starts from there.
        depth.set(depth.get() * (1 - lift.get()));
        lift.set(again ? withTiming(0, entering) : 0);
      }
      if (reducedMotion) {
        x.set(0);
        y.set(0);
        pull.set(0);
        depth.set(0);
        gone.set(withTiming(0, fading));
        return;
      }
      depth.set(withTiming(behind ? 1 : 0, entering));
      for (const value of [x, y, pull, gone]) {
        value.set(withTiming(0, entering));
      }
    },
    [depth, gone, leftAt, lift, position, pull, push, reducedMotion, x, y],
  );

  // The latest, by functions that never change: a screen drawn again under a finger does not
  // configure its pan anew.
  const sideways = useRef({ onRight, onLeft, onTouch, onAim });
  useLayoutEffect(() => {
    sideways.current = { onRight, onLeft, onTouch, onAim };
  });
  const aim = useCallback((aims: boolean) => sideways.current.onAim(aims), []);

  /** It is on its way out: its finger sent it, or the effect below. Once, whatever is drawn again. */
  const sent = useRef(false);
  /** How many times a finger sent it. */
  const [thrown, setThrown] = useState(0);
  useLayoutEffect(() => {
    if (role !== 'leaving') {
      sent.current = false;
      scheduleOnUI(settle, role === 'next', false);
    }
  }, [role, settle]);
  useLayoutEffect(() => {
    if (role === 'leaving' && !sent.current) {
      sent.current = true;
      // Read here, before the screen goes back to its top for the next card.
      scheduleOnUI(leave, null, position.get());
    }
  }, [leave, position, role]);
  // Sent, then called back before React drew anything: it is still the one in front, and out of sight.
  useEffect(() => {
    if (thrown === 0 || role !== 'front') {
      return;
    }
    const back = setTimeout(() => {
      if (sent.current) {
        sent.current = false;
        scheduleOnUI(settle, false, true);
        aim(false);
      }
    }, movements.leave.duration);
    return () => clearTimeout(back);
  }, [aim, role, settle, thrown]);
  // Called back, or gone.
  useLayoutEffect(() => {
    if (role !== 'leaving') {
      aim(false);
    }
  }, [aim, role]);
  useEffect(() => () => aim(false), [aim]);

  const cross = useCallback(
    (aims: boolean) => {
      tick();
      aim(aims);
    },
    [aim],
  );
  const goRight = useCallback(() => {
    sent.current = true;
    setThrown((times) => times + 1);
    aim(true);
    sideways.current.onRight();
  }, [aim]);
  const goLeft = useCallback(() => {
    aim(false);
    sideways.current.onLeft();
  }, [aim]);
  const comeBack = useCallback(() => aim(false), [aim]);
  const touch = useCallback(() => sideways.current.onTouch(), []);
  const pan = useCardPan({
    enabled: role === 'front',
    width,
    goesLeft: sides.left !== null,
    reducedMotion,
    x,
    pull,
    lift,
    grip,
    leave,
    position,
    leftAt,
    onTouch: touch,
    onCross: cross,
    onRight: goRight,
    onLeft: goLeft,
    onBack: comeBack,
  });

  const centre = { x: box.width / 2, y: box.height / 2 };
  const pose = useAnimatedStyle(() => {
    const [out, held] = [gone.get(), grip.get() ?? centre];
    const dx = x.get() + push.get() * (1 - out);
    const deep = depth.get() * (1 - lift.get());
    const at = leftAt.get();
    const tilt = reducedMotion ? 0 : tiltOf(dx, width) * (fades ? 1 - out : 1);
    const seen = !fades ? 1 : reducedMotion ? 1 - out : Math.min(1, (1 - out) / (1 - FADES_FROM));
    const shrunk = reducedMotion ? 1 : 1 - (1 - goalScale) * out;
    return {
      // The one after the next comes out of nothing while it rises behind.
      opacity: seen * Math.max(0, Math.min(1, 2 - deep)),
      transform: [
        // The screen that goes back to its top under a card on its way out does not take it along.
        { translateY: y.get() + deep * drop.get() + (at === null ? 0 : position.get() - at) },
        { translateX: dx },
        // It turns around the finger, which never slides on it, or around its centre.
        { translateX: held.x - centre.x },
        { translateY: held.y },
        { rotate: `${tilt}deg` },
        { translateX: centre.x - held.x },
        { translateY: -held.y },
        { scale: (1 - (1 - BEHIND.scale) * deep) * shrunk },
      ],
    };
  });

  // The height it had in front, kept while it leaves: the deck then has the one of the next card.
  const [height, setHeight] = useState<number>();
  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    // Behind too: a card there has the frame it will have in front, which iOS then does not say again.
    if (role !== 'leaving') {
      setHeight(layout.height);
      drop.set(BEHIND.peek + (1 - BEHIND.scale) * layout.height);
    }
  };
  const isFront = role === 'front';
  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        testID={`card:${name}`}
        onLayout={onLayout}
        pointerEvents={isFront ? 'auto' : 'none'}
        accessibilityElementsHidden={!isFront}
        importantForAccessibility={isFront ? 'auto' : 'no-hide-descendants'}
        style={[
          styles.card,
          isFront
            ? styles.front
            : role === 'next'
              ? [styles.next, { borderRadius: theme.radius.card }]
              : [styles.leaving, { height }],
          pose,
        ]}
      >
        {children}
        {role === 'next' ? null : (
          <>
            <SideWord
              side="right"
              does={sides.right}
              {...{ pull, width, box, position, topInset }}
            />
            {sides.left === null ? null : (
              <SideWord
                side="left"
                does={sides.left}
                {...{ pull, width, box, position, topInset }}
              />
            )}
          </>
        )}
      </Animated.View>
    </GestureDetector>
  );
}

type SideWordProps = Pick<SlotProps, 'box' | 'position' | 'topInset'> & {
  side: 'right' | 'left';
  does: Side;
  pull: SharedValue<number>;
  width: number;
};

/**
 * What a card would do if it were let go on this side: whole past the third. Near the top of what is
 * seen of the card, which may be longer than the screen. For the eye only: the buttons say the same.
 */
function SideWord({ side, does, pull, width, box, position, topInset }: SideWordProps) {
  const theme = useTheme();
  const colour = theme.colors[does.color];
  const top = box.y;
  const shown = useAnimatedStyle(() => {
    const pulled = side === 'right' ? pull.get() : -pull.get();
    const near = Math.max(0, pulled / (width * CARD_PAN.share));
    return {
      opacity: near >= 1 ? 1 : near * NEARLY,
      transform: [{ translateY: Math.max(0, position.get() + topInset - top) }],
    };
  });
  return (
    <Animated.View
      testID={`card-word:${side}`}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.word,
        {
          [side === 'right' ? 'left' : 'right']: theme.spacing.lg,
          top: theme.spacing.lg,
          paddingHorizontal: theme.spacing.md,
          paddingVertical: theme.spacing.xs,
          borderColor: colour,
          borderRadius: theme.radius.control,
          backgroundColor: theme.colors.surface,
        },
        shown,
      ]}
    >
      <ThemedText size="subheading" weight="bold" style={{ color: colour }}>
        {does.word}
      </ThemedText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  deck: {
    flexGrow: 1,
  },
  card: {
    // The top of a card stays under the bar whatever its size, longer than the screen or not.
    transformOrigin: 'top',
  },
  front: {
    flexGrow: 1,
  },
  next: {
    ...StyleSheet.absoluteFill,
    // Longer than the card in front, it would show under it.
    overflow: 'hidden',
  },
  leaving: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  word: {
    borderWidth: 2,
    position: 'absolute',
  },
});
