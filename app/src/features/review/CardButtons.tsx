import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Button } from '@/ui/Button';
import { BarAction } from '@/ui/glass/BarAction';
import { BarButton } from '@/ui/glass/BarButton';
import { Glass } from '@/ui/glass/Glass';
import { useBarControlSize } from '@/ui/glass/measures';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { deckTexts } from './texts';

type ItemProps = {
  onLater: () => void;
  onCorrect: () => void;
  onPass: () => void;
  /** Where « Bien rangé » is in its bar, not at the accessibility sizes. */
  onPassLayout?: (event: LayoutChangeEvent) => void;
};

/**
 * The three gestures of an item of the review, under its card and at the bottom of its fiche
 * (review-later design D6): in a `FloatingBar`, the first two in one pill, icon over word, then « Bien
 * rangé », as wide, so that none is cut beside the ring of the reading; at the accessibility sizes they end
 * the page instead, one above the other when they have no room.
 */
export function ItemButtons({ onLater, onCorrect, onPass, onPassLayout }: ItemProps) {
  const theme = useTheme();
  const radius = useBarControlSize() / 2;
  if (useAccessibilityTextSize()) {
    return (
      <View style={[styles.row, { columnGap: theme.spacing.sm }]}>
        <Button label={deckTexts.later} kind="secondary" fill="grow" onPress={onLater} />
        <Button label={deckTexts.correct} kind="secondary" fill="grow" onPress={onCorrect} />
        <Button label={deckTexts.pass} fill="grow" onPress={onPass} />
      </View>
    );
  }
  return (
    <>
      <Glass radius={radius} style={styles.pill}>
        <BarAction icon="clock" word={deckTexts.later} oneLine colour="text" onPress={onLater} />
        <BarAction
          icon="pencil"
          word={deckTexts.correct}
          oneLine
          colour="text"
          onPress={onCorrect}
        />
      </Glass>
      <BarButton
        kind="ink"
        icon="checkmark"
        label={deckTexts.pass}
        even
        onPress={onPass}
        onLayout={onPassLayout}
      />
    </>
  );
}

type ProposalProps = {
  /** Accepted, renamed or merged on this screen. */
  treated: boolean;
  onPass: () => void;
};

/** What goes on from a proposal: « Plus tard » while it is untreated, « Suivante » once it is. */
export function ProposalButton({ treated, onPass }: ProposalProps) {
  const label = treated ? deckTexts.next : deckTexts.later;
  if (useAccessibilityTextSize()) {
    return <Button label={label} kind={treated ? 'primary' : 'secondary'} onPress={onPass} />;
  }
  return treated ? (
    <BarButton kind="ink" icon="arrow.right" label={label} alone onPress={onPass} />
  ) : (
    <BarButton kind="glass" icon="clock" label={label} alone onPress={onPass} />
  );
}

const styles = StyleSheet.create({
  // As wide as the button beside it, whatever their texts.
  pill: {
    alignItems: 'stretch',
    flexBasis: 0,
    flexDirection: 'row',
    flexGrow: 1,
    flexShrink: 1,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
