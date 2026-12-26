import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useEffectEvent, useRef, useState, type ReactElement } from 'react';
import { StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import { SENDING, WritePending } from '@/features/classification/WritePending';
import { useSeen } from '@/features/navigation/useSeen';
import type { CategoryNode } from '@/features/offline/categoryTree';
import type { ReviewEntry } from '@/features/offline/queries';
import { Button } from '@/ui/Button';
import { FloatingBar } from '@/ui/glass/FloatingBar';
import { useBarHeight } from '@/ui/glass/measures';
import { PageFade } from '@/ui/glass/PageFade';
import { success } from '@/ui/haptics';
import type { SpokenAction } from '@/ui/menuAccessibility';
import { CardDeck, NOT_MEASURED, type Sides } from '@/ui/motion/CardDeck';
import { Entrance } from '@/ui/motion/Entrance';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { useScrollPosition } from '@/ui/motion/scroll';
import { TrackedScrollView } from '@/ui/motion/TrackedScrollView';
import { ScrollToTop } from '@/ui/ScrollToTop';
import { StateMascot } from '@/ui/StateMessage';
import { useBottomInset } from '@/ui/tabBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';
import { useToastRoom } from '@/ui/Toast';
import { useFocusWhen } from '@/ui/useFocusWhen';

import { ItemButtons, ProposalButton } from './CardButtons';
import { CategoryDock } from './CategoryDock';
import type { DeckCard } from './deck';
import type { ShownProposal } from './ProposalCard';
import { ReviewCard } from './ReviewCard';
import { CORRECT_ITEM, deckTexts, DONE_HELP, placeText, untreatedText } from './texts';
import { TextAction } from './TextAction';
import { useDock } from './useDock';

/** What a card has here that a row of the list has not. */
export type CardExtras = {
  actions?: readonly SpokenAction[];
  takesFocus?: boolean;
  place?: string;
};

type Props = {
  subtitle: string | null;
  /** In place of the items on the last page, when the review has none. */
  nothing: string | null;
  /** Every card, in the order they are shown. */
  cards: readonly DeckCard[];
  /** The place of the card shown, from 0; the last page after them all. */
  front: number;
  entries: ReadonlyMap<string, ReviewEntry>;
  /** The root categories of the library, in its order. */
  roots: readonly CategoryNode[];
  proposals: ReadonlyMap<string, ShownProposal>;
  isTreated: (key: string) => boolean;
  /** The card of a proposal with its gestures, the same as in the list. */
  renderProposal: (proposal: ShownProposal, onCard: CardExtras) => ReactElement;
  /** How many proposals were not treated. */
  untreated: number;
  /** A write waits: « Terminer la revue » does nothing. */
  pending: boolean;
  /** The last page was shown before: it does not enter again. */
  ended: boolean;
  onEnd: () => void;
  /** Passes the card in front, this one only when a key is given. */
  onPass: (key?: string) => void;
  onBack: () => void;
  /** A finger is laid on the card in front. */
  onTouch: () => void;
  onCorrect: (id: string) => void;
  onShowList: () => void;
  onFinish: () => void;
};

/**
 * The review card by card (RG-148, review-deck design D1, D11): « Précédente », the place, « Tout
 * voir », then one card, then, floating over the page, the row of the categories the cards go to and
 * the buttons. At the accessibility text sizes the buttons follow the card in the scroll: fixed, they
 * could cover half the screen. What a finger does to a card and how it leaves are `CardDeck`'s; each
 * gesture has its button and its action of VoiceOver.
 */
export function ReviewDeck(props: Props) {
  const { subtitle, cards, front, pending, onPass, onBack, onCorrect, onShowList } = props;
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  const headerHeight = useHeaderHeight();
  const visibleHeight = useVisibleHeight(headerHeight);
  const position = useScrollPosition(-headerHeight);
  const screen = useRef<ScrollViewInstance>(null);
  const [barHeight, setBarHeight] = useBarHeight();
  const [box, setBox] = useState(NOT_MEASURED);
  /** The card past the third under the finger, then on its way: its category comes and stands out. */
  const [aiming, setAiming] = useState<string | null>(null);
  const dock = useDock({ ...props, aiming }, { box, headerHeight, visibleHeight, barHeight });
  const card = cards[front];
  /** On the last page the bar keeps the buttons of the last card: it goes down, and comes back with it. */
  const barCard = card ?? cards.at(-1);
  const hasBar = barCard !== undefined && !accessibilitySize;
  const barGone = card === undefined;
  /** How high what floats over the page is: the buttons, and the row, alone on the last page. */
  const floating = dock.present ? dock.height : hasBar && !barGone ? barHeight : 0;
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
        contentContainerStyle={{
          gap: theme.spacing.md,
          minHeight: visibleHeight,
          padding: theme.spacing.lg,
          paddingBottom: theme.spacing.lg + floating,
        }}
      >
        <Status subtitle={subtitle} pending={pending} />
        <View style={[styles.top, { columnGap: theme.spacing.md }]}>
          <TextAction label={deckTexts.back} back disabled={front === 0} onPress={onBack} />
          {card === undefined ? null : (
            <ThemedText size="callout" color="textMuted">
              {placeText(front + 1, cards.length)}
            </ThemedText>
          )}
          <TextAction label={deckTexts.all} onPress={onShowList} />
        </View>
        <CardDeck
          cards={cards}
          front={front}
          position={position}
          topInset={headerHeight}
          box={box}
          onBox={setBox}
          sidesOf={(shown) => sidesOf(shown, props)}
          goalOf={dock.goalOf}
          onRight={({ key }) => onPass(key)}
          onLeft={(shown) => (shown.kind === 'item' ? onCorrect(shown.id) : undefined)}
          onTouch={props.onTouch}
          onAim={({ key }, aims) =>
            setAiming((before) => (aims ? key : before === key ? null : before))
          }
          renderCard={(shown, takesFocus) => (
            <Card card={shown} takesFocus={takesFocus} {...props} />
          )}
          renderEnd={(takesFocus) => <LastPage takesFocus={takesFocus} {...props} />}
        />
        {accessibilitySize && card !== undefined ? <Buttons card={card} {...props} /> : null}
      </TrackedScrollView>
      {hasBar ? (
        <PageFade height={dock.present ? dock.height : barHeight} gone={barGone && !dock.present} />
      ) : null}
      {/* Another card starts at its top. */}
      <ScrollToTop screen={screen} when={front} animated={false} />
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
function Status({ subtitle, pending }: Pick<Props, 'subtitle' | 'pending'>) {
  const hidden = pending || subtitle === null;
  return (
    <View testID="review-status">
      <View
        testID="review-status-room"
        accessibilityElementsHidden={hidden}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        style={{ opacity: hidden ? 0 : 1 }}
      >
        <ThemedText size="callout" color="textMuted">
          {subtitle ?? SENDING}
        </ThemedText>
      </View>
      <View testID="review-status-pending" style={styles.over}>
        <WritePending pending={pending} />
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

/** What a card does on each side, as its buttons say it: a proposal has nothing on the left. */
function sidesOf(card: DeckCard, { isTreated }: Pick<Props, 'isTreated'>): Sides {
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
function Card(props: CardProps & { takesFocus: boolean }) {
  const { card, cards, front, entries, proposals, takesFocus } = props;
  const { renderProposal, onPass, onBack, onCorrect } = props;
  const actions: SpokenAction[] = [
    { key: 'pass', title: sidesOf(card, props).right.word, onPress: () => onPass(card.key) },
  ];
  if (card.kind === 'item') {
    actions.push({ key: 'correct', title: CORRECT_ITEM, onPress: () => onCorrect(card.id) });
  }
  if (front > 0) {
    actions.push({ key: 'back', title: deckTexts.back, onPress: onBack });
  }
  const extras = { actions, takesFocus, place: placeText(front + 1, cards.length) };
  if (card.kind === 'item') {
    const entry = entries.get(card.id);
    return entry === undefined ? null : <ReviewCard entry={entry} {...extras} />;
  }
  const proposal = proposals.get(card.key);
  return proposal === undefined ? null : renderProposal(proposal, extras);
}

function Buttons({ card, isTreated, onCorrect, onPass }: CardProps) {
  return card.kind === 'item' ? (
    <ItemButtons even onCorrect={() => onCorrect(card.id)} onPass={() => onPass()} />
  ) : (
    <ProposalButton treated={isTreated(card.key)} onPass={() => onPass()} />
  );
}

/**
 * After the last card: what is left, and « Terminer la revue ». In the page, not where « Bien rangé »
 * was: a finger that goes on pressing must not complete the review.
 */
function LastPage({
  nothing,
  untreated,
  pending,
  takesFocus,
  ended,
  onEnd,
  onFinish,
}: Props & { takesFocus: boolean }) {
  const theme = useTheme();
  const title = useFocusWhen(takesFocus);
  const left = untreatedText(untreated);
  // Reached by the last card, for the first time of this review: not on opening it there.
  const [celebrates] = useState(takesFocus && !ended);
  const reached = useEffectEvent(() => {
    if (celebrates) {
      success();
    }
    onEnd();
  });
  useEffect(() => reached(), []);
  const large = useAccessibilityTextSize();
  const parts = [
    large ? null : <StateMascot key="mascot" pose="awake" />,
    <View
      key="title"
      ref={title}
      accessible
      accessibilityRole="header"
      accessibilityLabel={deckTexts.end}
    >
      <Title size="heading">{deckTexts.end}</Title>
    </View>,
    nothing === null ? null : (
      <ThemedText key="nothing" color="textMuted">
        {nothing}
      </ThemedText>
    ),
    left === null ? null : <ThemedText key="left">{left}</ThemedText>,
    <ThemedText key="help" color="textMuted">
      {DONE_HELP}
    </ThemedText>,
    <Button key="finish" label={deckTexts.finish} disabled={pending} onPress={onFinish} />,
  ].filter((part) => part !== null);
  const page = (
    <View style={{ gap: theme.spacing.md, paddingTop: theme.spacing.xl }}>
      {parts.map((part, order) => (
        <Entrance key={part.key} testID={`end:${part.key}`} order={order}>
          {part}
        </Entrance>
      ))}
    </View>
  );
  return celebrates ? <EntranceScope>{page}</EntranceScope> : page;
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
