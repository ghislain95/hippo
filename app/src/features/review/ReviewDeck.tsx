import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useMemo, useRef, useState, type ReactElement, type RefObject } from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';

import { SENDING, WritePending } from '@/features/classification/WritePending';
import { useSeen } from '@/features/navigation/useSeen';
import type { CategoryNode } from '@/features/offline/categoryTree';
import type { ReviewEntry } from '@/features/offline/queries';
import { categoryFill } from '@/ui/colour';
import { ofCards, placeOfCard } from '@/ui/deckTexts';
import { FloatingBar } from '@/ui/glass/FloatingBar';
import { hasGlass } from '@/ui/glass/Glass';
import { useBarHeight } from '@/ui/glass/measures';
import { PageFade } from '@/ui/glass/PageFade';
import type { SpokenAction } from '@/ui/menuAccessibility';
import {
  CardDeck,
  NOT_MEASURED,
  type CardGoal,
  type CardMove,
  type Sides,
} from '@/ui/motion/CardDeck';
import { whenOf } from '@/ui/motion/movements';
import { RollingNumber } from '@/ui/motion/RollingNumber';
import { useScrollPosition } from '@/ui/motion/scroll';
import { Surfacing } from '@/ui/motion/Surfacing';
import { TrackedScrollView } from '@/ui/motion/TrackedScrollView';
import { ScrollToTop } from '@/ui/ScrollToTop';
import { useBottomInset } from '@/ui/tabBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { themeFor } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';
import { useToastRoom } from '@/ui/Toast';
import { useKeyboardHeight } from '@/ui/useKeyboardHeight';
import { useReducedMotion } from '@/ui/useReducedMotion';
import { useRevealFocused } from '@/ui/useRevealFocused';
import { useScreenReader } from '@/ui/useScreenReader';

import { ItemButtons, ProposalButton } from './CardButtons';
import type { Done } from './cardSteps';
import { CategoryDock } from './CategoryDock';
import type { DeckCard } from './deck';
import type { EndProps } from './end/EndTexts';
import { LastPage } from './end/LastPage';
import { Night } from './end/Night';
import type { Ending } from './end/useCelebration';
import { useNightfall } from './end/useNightfall';
import { useOpening } from './opening/openingSea';
import type { ShownProposal } from './ProposalCard';
import { ReviewCard } from './ReviewCard';
import { CORRECT_ITEM, deckTexts } from './texts';
import { TextAction } from './TextAction';
import { useDock } from './useDock';

/** What a card has here that a row of the list has not. */
export type CardExtras = {
  actions?: readonly SpokenAction[];
  takesFocus?: boolean;
  place?: string;
  /** It is the card in front, not the one behind it nor the one that leaves. */
  inFront?: boolean;
  /** What is typed on it is laid out, or changed size. */
  onNameLaidOut?: () => void;
};

type Props = {
  subtitle: string | null;
  /** In place of the items on the last page, when the review has none. */
  nothing: string | null;
  /** Every card, in the order they are shown. */
  cards: readonly DeckCard[];
  /** The place of the card shown, from 0; the last page after them all. */
  front: number;
  /** How many cards the review has: those of the pile, and those laid aside. */
  count: number;
  /** How many times another card came in front. */
  turns: number;
  /** How many wait for the last page, laid aside. */
  waiting: number;
  /** The keys of the cards put off. */
  marked: ReadonlySet<string>;
  /** The last thing done to a card, another object each time. */
  last: Done | null;
  /** « Précédente » has something to undo. */
  canGoBack: boolean;
  entries: ReadonlyMap<string, ReviewEntry>;
  /** The root categories of the library, in its order. */
  roots: readonly CategoryNode[];
  proposals: ReadonlyMap<string, ShownProposal>;
  isTreated: (key: string) => boolean;
  /** The card of a proposal with its gestures, the same as in the list. */
  renderProposal: (proposal: ShownProposal, onCard: CardExtras) => ReactElement;
  /** How many proposals were not treated. */
  untreated: number;
  /** A write waits: it is said, and « Terminer la revue » does nothing. */
  pending: boolean;
  /** The review is completed, its hundred being shown: « Terminer la revue » does nothing more. */
  finished: boolean;
  /** Something hides the screen, the night too: that one rests. */
  covered: boolean;
  /** What was seen of the last page before: once seen, it does not enter again. */
  ending: Ending;
  onEnding: (ending: Ending) => void;
  /** Passes the card in front, this one only when a key is given. */
  onPass: (key?: string) => void;
  /** « Plus tard »: puts the card in front off, this one only when a key is given. */
  onLater: (key?: string) => void;
  onBack: () => void;
  /** Something is typed on the card in front, in `typed`: no finger takes it, and it is seen whole. */
  typing: boolean;
  typed: RefObject<ViewInstance | null>;
  /** A finger is laid on the card in front. */
  onTouch: () => void;
  onCorrect: (id: string) => void;
  onShowList: () => void;
  onFinish: () => void;
  /** « Garder pour demain »: leaves the review as it is. */
  onKeep: () => void;
  /** The night of the last page is behind the native bar, or no longer. */
  onNight: (night: BehindBar | null) => void;
};

/** The night behind the native bar: whole, or taller than the window, the lines of the top going under it. */
export type BehindBar = 'whole' | 'scrolls';

/** How high the lines over the cards are, before they are measured, at the standard text size. */
const LINES = 104;

/**
 * The review card by card (RG-148, review-deck design D1, D11): « Précédente », the place,
 * « Liste », then one card, then, floating over the page, the row of the categories the cards go to and
 * the buttons. At the accessibility text sizes the buttons follow the card in the scroll: fixed, they
 * could cover half the screen. What a finger does to a card and how it leaves are `CardDeck`'s; each
 * gesture has its button and its action of VoiceOver. After the last card, the night (`Night`).
 */
export function ReviewDeck(props: Props) {
  const { subtitle, cards, front, pending, onNight } = props;
  const { onPass, onBack, onCorrect, onShowList, typing, typed } = props;
  const { nothing, waiting, untreated, finished, covered, ending, onEnding } = props;
  const { onFinish, onKeep } = props;
  // Named one by one: a prop of the deck that the last page does not read would go down to its texts.
  const end: EndProps = {
    nothing,
    waiting,
    untreated,
    pending: pending || finished,
    ending,
    onEnding,
    onFinish,
    onKeep,
  };
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  const headerHeight = useHeaderHeight();
  const visibleHeight = useVisibleHeight(headerHeight);
  const position = useScrollPosition(-headerHeight);
  const screen = useRef<ScrollViewInstance>(null);
  const [barHeight, setBarHeight] = useBarHeight();
  const { covers, onFall } = useOpening();
  // The cards tell their place in what brings them up (`Surfacing`), which has its own in the page.
  const [deckBox, setDeckBox] = useState(NOT_MEASURED);
  const [deckTop, setDeckTop] = useState(0);
  const box = useMemo(() => ({ ...deckBox, y: deckTop + deckBox.y }), [deckBox, deckTop]);
  /** The card past the third under the finger, then on its way: its category comes and stands out. */
  const [aiming, setAiming] = useState<string | null>(null);
  const card = cards[front];
  const { last } = props;
  const move = useMemo(() => moveOf(last), [last]);
  const window = useWindowDimensions();
  /** The lines over the cards, from under the native bar. */
  const lines = box.y > 0 ? box.y : LINES * window.fontScale;
  const reducedMotion = useReducedMotion();
  const spoken = useScreenReader();
  // VoiceOver reads nothing under the edge of the screen.
  const still = spoken || reducedMotion;
  const edgeAt = (y: number) => whenOf('tide', 1 - y / window.height);
  const night = useNightfall(card === undefined && !accessibilitySize, {
    page: edgeAt(headerHeight + lines / 2),
    bar: edgeAt(0.75 * headerHeight),
    still,
    spoken,
  });
  const [nightHeight, setNightHeight] = useState(0);
  const { overBar } = night;
  const scrolls = nightHeight > window.height;
  useEffect(() => {
    // Without glass, the native bar is opaque: the night stays under it.
    onNight(overBar && hasGlass() ? (scrolls ? 'scrolls' : 'whole') : null);
    return () => onNight(null);
  }, [onNight, overBar, scrolls]);
  const ground = night.overPage ? 'dark' : undefined;
  const dock = useDock(
    { ...props, aiming },
    { box, headerHeight, visibleHeight, barHeight, night: night.up },
  );
  /** On the last page the bar keeps the buttons of the last card: it goes down, and comes back with it. */
  const [lastCard, setLastCard] = useState(card);
  if (card !== undefined && lastCard !== card) {
    setLastCard(card);
  }
  const barCard = card ?? lastCard ?? cards.at(-1);
  const hasBar = barCard !== undefined && !accessibilitySize;
  const barGone = card === undefined;
  /** How high what floats over the page is: the buttons, and the row, alone as the last card lands. */
  const buttons = hasBar && !barGone ? barHeight : 0;
  const floating = night.up ? 0 : dock.present ? dock.height : buttons;
  // The room is added under the card, which keeps its size.
  const keyboardHeight = useKeyboardHeight();
  const underKeyboard = typing ? Math.max(0, keyboardHeight - floating) : 0;
  const content = useRef<ViewInstance>(null);
  const reveal = useRevealFocused(screen, content, typed);
  /** How many times something was typed to its end: the page then comes back to its top. */
  const [typedOnce, setTypedOnce] = useState({ typing, ends: 0 });
  if (typedOnce.typing !== typing) {
    setTypedOnce({ typing, ends: typedOnce.ends + (typing ? 0 : 1) });
  }
  useToastRoom(useSeen() ? floating : 0);
  return (
    <>
      <TrackedScrollView
        ref={screen}
        position={position}
        testID="review-screen"
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        // The top is above the zero offset, under the native header (`ScrollToTop`).
        scrollToOverflowEnabled
        // The name of a proposal is typed on its card: its buttons answer over the keyboard.
        keyboardShouldPersistTaps="handled"
        innerViewRef={content}
        onContentSizeChange={reveal}
        contentContainerStyle={{
          gap: theme.spacing.md,
          // The night goes under the bar and to the bottom of the screen: taller, it scrolls.
          minHeight:
            visibleHeight +
            underKeyboard +
            (night.drawn ? Math.max(0, nightHeight - window.height) : 0),
          padding: theme.spacing.lg,
          paddingBottom: theme.spacing.lg + floating + underKeyboard,
        }}
      >
        {night.drawn ? (
          <Night
            {...end}
            nightfall={night}
            still={still}
            covered={covered}
            headerHeight={headerHeight}
            top={headerHeight + lines}
            room={window.height - headerHeight - visibleHeight + barHeight + theme.spacing.lg}
            onHeight={setNightHeight}
          />
        ) : null}
        <Status subtitle={subtitle} pending={pending} ground={ground} />
        <View style={[styles.top, { columnGap: theme.spacing.md }]}>
          <TextAction
            label={deckTexts.back}
            icon="chevron.left"
            disabled={!props.canGoBack}
            onPress={onBack}
            ground={ground}
          />
          {card === undefined ? null : (
            <RollingNumber
              testID="review-place"
              value={front + 1}
              after={ofCards(props.count)}
              size="callout"
              color="textMuted"
            />
          )}
          <TextAction
            label={deckTexts.all}
            icon="list.bullet"
            onPress={onShowList}
            ground={ground}
          />
        </View>
        <Surfacing
          under={() => covers() && card !== undefined}
          onFall={onFall}
          onLayout={({ nativeEvent: { layout } }) => setDeckTop(layout.y)}
        >
          <CardDeck
            cards={cards}
            front={front}
            move={move}
            position={position}
            topInset={headerHeight}
            box={box}
            onBox={setDeckBox}
            sidesOf={(shown) => sidesOf(shown, props)}
            goalOf={(shown, way) => (way === undefined ? dock.goalOf(shown) : awayOf(last, window))}
            edgeColourOf={(shown) => edgeColourOf(shown, props.entries) ?? theme.colors.soft}
            locked={typing}
            onRight={({ key }) => onPass(key)}
            onLeft={(shown) => (shown.kind === 'item' ? onCorrect(shown.id) : undefined)}
            onTouch={props.onTouch}
            onAim={({ key }, aims) =>
              setAiming((before) => (aims ? key : before === key ? null : before))
            }
            renderCard={(shown, takesFocus) => (
              <Card card={shown} takesFocus={takesFocus} onNameLaidOut={reveal} {...props} />
            )}
            renderEnd={(takesFocus) =>
              accessibilitySize ? <LastPage {...end} takesFocus={takesFocus} /> : null
            }
          />
        </Surfacing>
        {accessibilitySize && card !== undefined ? <Buttons card={card} {...props} /> : null}
      </TrackedScrollView>
      {hasBar ? (
        // Over the page, so over the night too: it comes back once that one is down.
        <PageFade
          height={dock.present ? barHeight + theme.spacing.sm + dock.size : barHeight}
          gone={barGone || night.drawn}
        />
      ) : null}
      {/* Another card starts at its top. */}
      <ScrollToTop screen={screen} when={props.turns} animated={false} />
      <ScrollToTop screen={screen} when={typedOnce.ends} animated />
      {dock.present ? (
        <CategoryDock
          tiles={dock.tiles}
          size={dock.size}
          bottom={dock.bottom}
          lowered={dock.lowered}
          aimed={dock.aimed}
          front={front}
        />
      ) : null}
      {hasBar ? (
        <FloatingBar testID="review-bar" onHeight={setBarHeight} gone={barGone}>
          <Buttons card={barCard} {...props} />
        </FloatingBar>
      ) : null}
    </>
  );
}

/**
 * How many items this review files, or « Envoi au serveur… » in its place while a write waits: it has
 * the same room either way, so that no card moves under the finger.
 */
function Status({
  subtitle,
  pending,
  ground,
}: Pick<Props, 'subtitle' | 'pending'> & { ground: 'dark' | undefined }) {
  const theme = useTheme();
  const { textMuted: color } = (ground === undefined ? theme : themeFor(ground)).colors;
  const hidden = pending || subtitle === null;
  return (
    <View testID="review-status">
      <View
        testID="review-status-room"
        accessibilityElementsHidden={hidden}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        style={{ opacity: hidden ? 0 : 1 }}
      >
        <ThemedText size="callout" style={{ color }}>
          {subtitle ?? SENDING}
        </ThemedText>
      </View>
      <View testID="review-status-pending" style={styles.over}>
        <WritePending pending={pending} ground={ground} />
      </View>
    </View>
  );
}

/** What the native bars leave of the screen: the card fills it, and the screen then scrolls. */
function useVisibleHeight(headerHeight: number): number {
  const { height } = useWindowDimensions();
  return height - headerHeight - useBottomInset();
}

type CardProps = Props & { card: DeckCard };

/** What `CardDeck` is told of the last thing done; null for a card passed or called back, which it sees. */
function moveOf(last: Done | null): CardMove | null {
  switch (last?.kind) {
    case 'later':
      return { key: last.key, way: 'under' };
    case 'laterUndone':
      return { key: last.key, way: 'over' };
    case 'aside':
      return { key: last.key, way: 'out' };
    case 'asideUndone':
      return { key: last.key, way: 'in' };
    case 'deleted':
    case 'asked':
      return last.seen ? { key: last.key, way: 'out' } : null;
    default:
      return null;
  }
}

/**
 * Where a card that goes out of the pile ends (review-later design D4): out of the screen by its top, laid
 * aside, and smaller, to the right, for an item to be analysed again; one deleted dissolves where it is.
 */
function awayOf(last: Done | null, window: { width: number; height: number }): CardGoal {
  if (last?.kind === 'deleted') {
    return { x: 0, y: 40, scale: 0.72, dissolves: true };
  }
  return last?.kind === 'asked'
    ? { x: 0.3 * window.width, y: -window.height, scale: 0.6 }
    : { x: 0, y: -window.height, scale: 0.9 };
}

/** The colour of the edge of a card in the pile aside: the one of its category; undefined without any. */
function edgeColourOf(
  card: DeckCard,
  entries: ReadonlyMap<string, ReviewEntry>,
): string | undefined {
  const category = card.kind === 'item' ? entries.get(card.id)?.category : null;
  return category ? categoryFill(category.color).fill : undefined;
}

/** What a card does on each side, as its buttons say it: a proposal has nothing on the left. */
function sidesOf(
  card: DeckCard,
  { isTreated }: Pick<Props, 'isTreated'>,
): Sides & { right: NonNullable<Sides['right']> } {
  if (card.kind === 'item') {
    return {
      right: { word: deckTexts.pass, color: 'success' },
      left: { word: deckTexts.correct, color: 'accent' },
    };
  }
  // Green is for what is done: « Plus tard » does nothing of it.
  return isTreated(card.key)
    ? { right: { word: deckTexts.next, color: 'success' }, left: null }
    : { right: { word: deckTexts.later, color: 'textMuted' }, left: null };
}

/** A card, in front, behind or leaving; its actions are those of the one in front, the only one read. */
function Card(props: CardProps & { takesFocus: boolean; onNameLaidOut: () => void }) {
  const { card, cards, front, count, canGoBack, entries, proposals, takesFocus } = props;
  const { onNameLaidOut } = props;
  const { marked, renderProposal, onPass, onLater, onBack, onCorrect } = props;
  const actions: SpokenAction[] = [
    { key: 'pass', title: sidesOf(card, props).right.word, onPress: () => onPass(card.key) },
  ];
  if (card.kind === 'item') {
    actions.push({ key: 'later', title: deckTexts.later, onPress: () => onLater(card.key) });
    actions.push({ key: 'correct', title: CORRECT_ITEM, onPress: () => onCorrect(card.id) });
  }
  if (canGoBack) {
    actions.push({ key: 'back', title: deckTexts.back, onPress: onBack });
  }
  const extras = {
    actions,
    takesFocus,
    place: placeOfCard(front + 1, count),
    inFront: cards[front] === card,
    onNameLaidOut,
  };
  if (card.kind === 'item') {
    const entry = entries.get(card.id);
    return entry === undefined ? null : (
      <ReviewCard
        entry={entry}
        actions={extras.actions}
        takesFocus={takesFocus}
        place={extras.place}
        marked={marked.has(card.key)}
      />
    );
  }
  const proposal = proposals.get(card.key);
  return proposal === undefined ? null : renderProposal(proposal, extras);
}

function Buttons({ card, isTreated, onLater, onCorrect, onPass }: CardProps) {
  return card.kind === 'item' ? (
    <ItemButtons
      onLater={() => onLater()}
      onCorrect={() => onCorrect(card.id)}
      onPass={() => onPass()}
    />
  ) : (
    <ProposalButton treated={isTreated(card.key)} onPass={() => onPass()} />
  );
}

const styles = StyleSheet.create({
  over: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  top: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
});
