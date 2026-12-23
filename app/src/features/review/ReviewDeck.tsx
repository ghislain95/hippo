import { useHeaderHeight } from 'expo-router/react-navigation';
import { useRef, useState, type ReactElement } from 'react';
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WritePending } from '@/features/classification/WritePending';
import type { ReviewEntry } from '@/features/offline/queries';
import { useFicheEntry } from '@/features/offline/useFicheEntry';
import { Button } from '@/ui/Button';
import { ScrollToTop } from '@/ui/ScrollToTop';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { BottomBar } from './BottomBar';
import { ItemButtons, ProposalButton } from './CardButtons';
import type { DeckCard } from './deck';
import type { ShownProposal } from './ProposalCard';
import { ReviewCard } from './ReviewCard';
import { deckTexts, DONE_HELP, placeText, untreatedText } from './texts';
import { TextAction } from './TextAction';

type Props = {
  subtitle: string | null;
  /** In place of the items on the last page, when the review has none. */
  nothing: string | null;
  /** Every card, in the order they are shown. */
  cards: readonly DeckCard[];
  /** The place of the card shown, from 0; the last page after them all. */
  front: number;
  entries: ReadonlyMap<string, ReviewEntry>;
  proposals: ReadonlyMap<string, ShownProposal>;
  isTreated: (key: string) => boolean;
  /** The card of a proposal with its gestures, the same as in the list. */
  renderProposal: (proposal: ShownProposal) => ReactElement;
  /** How many proposals were not treated. */
  untreated: number;
  /** A write waits: « Terminer la revue » does nothing. */
  pending: boolean;
  onPass: () => void;
  onBack: () => void;
  onCorrect: (id: string) => void;
  onShowList: () => void;
  onFinish: () => void;
};

/**
 * The review card by card (RG-148, review-deck design D1, D11): « Précédente », the place, « Tout
 * voir », then one card, its buttons fixed above the tab bar. At the accessibility text sizes they
 * follow the card in the scroll: fixed, they could cover half the screen.
 */
export function ReviewDeck(props: Props) {
  const { subtitle, cards, front, pending, onBack, onShowList } = props;
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  const visibleHeight = useVisibleHeight();
  const screen = useRef<ScrollViewInstance>(null);
  const [barHeight, setBarHeight] = useState(0);
  const card = cards[front];
  const next = cards[front + 1];
  const buttons = card === undefined ? null : <Buttons card={card} {...props} />;
  const fixed = buttons !== null && !accessibilitySize;
  return (
    <>
      <ScrollView
        ref={screen}
        testID="review-screen"
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        // The top is above the zero offset, under the native header (`ScrollToTop`).
        scrollToOverflowEnabled
        contentContainerStyle={{
          gap: theme.spacing.md,
          minHeight: visibleHeight,
          padding: theme.spacing.lg,
          paddingBottom: theme.spacing.lg + (fixed ? barHeight : 0),
        }}
      >
        {subtitle === null ? null : (
          <ThemedText size="callout" color="textMuted">
            {subtitle}
          </ThemedText>
        )}
        <WritePending pending={pending} />
        <View style={[styles.top, { columnGap: theme.spacing.md }]}>
          <TextAction label={deckTexts.back} back disabled={front === 0} onPress={onBack} />
          {card === undefined ? null : (
            <ThemedText size="callout" color="textMuted">
              {placeText(front + 1, cards.length)}
            </ThemedText>
          )}
          <TextAction label={deckTexts.all} onPress={onShowList} />
        </View>
        {card === undefined ? (
          <LastPage {...props} />
        ) : (
          <Card key={card.key} card={card} {...props} />
        )}
        {accessibilitySize ? buttons : null}
      </ScrollView>
      {/* Another card starts at its top. */}
      <ScrollToTop screen={screen} when={front} animated={false} />
      {next?.kind === 'item' ? <NextFiche key={next.key} id={next.id} /> : null}
      {fixed ? (
        <BottomBar
          testID="review-bar"
          onLayout={(event) => setBarHeight(event.nativeEvent.layout.height)}
        >
          {buttons}
        </BottomBar>
      ) : null}
    </>
  );
}

/** What the native bars leave of the screen: the card fills it, and the screen then scrolls. */
function useVisibleHeight(): number {
  const { height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  return height - useHeaderHeight() - bottom;
}

type CardProps = Props & { card: DeckCard };

function Card({ card, entries, proposals, renderProposal }: CardProps) {
  if (card.kind === 'item') {
    const entry = entries.get(card.id);
    return entry === undefined ? null : <ReviewCard entry={entry} />;
  }
  const proposal = proposals.get(card.key);
  return proposal === undefined ? null : renderProposal(proposal);
}

function Buttons({ card, isTreated, onCorrect, onPass }: CardProps) {
  return card.kind === 'item' ? (
    <ItemButtons onCorrect={() => onCorrect(card.id)} onPass={onPass} />
  ) : (
    <ProposalButton treated={isTreated(card.key)} onPass={onPass} />
  );
}

/** Reads the fiche of the card after: it is there when the card is. Draws nothing. */
function NextFiche({ id }: { id: string }) {
  useFicheEntry(id);
  return null;
}

/**
 * After the last card: what is left, and « Terminer la revue ». In the page, not where « Bien rangé »
 * was: a finger that goes on pressing must not complete the review.
 */
function LastPage({ nothing, untreated, pending, onFinish }: Props) {
  const theme = useTheme();
  const left = untreatedText(untreated);
  return (
    <View style={{ gap: theme.spacing.md, paddingTop: theme.spacing.xl }}>
      <ThemedText size="heading" weight="bold" accessibilityRole="header">
        {deckTexts.end}
      </ThemedText>
      {nothing === null ? null : <ThemedText color="textMuted">{nothing}</ThemedText>}
      {left === null ? null : <ThemedText>{left}</ThemedText>}
      <ThemedText color="textMuted">{DONE_HELP}</ThemedText>
      <Button label={deckTexts.finish} disabled={pending} onPress={onFinish} />
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
});
