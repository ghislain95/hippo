import { StyleSheet, View } from 'react-native';

import { Button } from '@/ui/Button';
import { BarButton } from '@/ui/glass/BarButton';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { deckTexts } from './texts';

type ItemProps = {
  /** Of the same width, when nothing else is in their bar. */
  even: boolean;
  onCorrect: () => void;
  onPass: () => void;
};

/**
 * The two gestures of an item of the review, under its card and at the bottom of its fiche: side by
 * side in a `FloatingBar`; at the accessibility sizes they end the page instead, one above the other
 * when they have no room.
 */
export function ItemButtons({ even, onCorrect, onPass }: ItemProps) {
  const theme = useTheme();
  if (useAccessibilityTextSize()) {
    return (
      <View style={[styles.row, { columnGap: theme.spacing.sm }]}>
        <Button label={deckTexts.correct} kind="secondary" fill="grow" onPress={onCorrect} />
        <Button label={deckTexts.pass} fill="grow" onPress={onPass} />
      </View>
    );
  }
  return (
    <>
      <BarButton
        kind="glass"
        icon="slider.horizontal.3"
        label={deckTexts.correct}
        even={even}
        onPress={onCorrect}
      />
      <BarButton kind="ink" icon="checkmark" label={deckTexts.pass} even={even} onPress={onPass} />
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
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
