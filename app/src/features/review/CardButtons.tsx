import { StyleSheet, View } from 'react-native';

import { Button } from '@/ui/Button';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { deckTexts } from './texts';

type ItemProps = {
  onCorrect: () => void;
  onPass: () => void;
};

/**
 * The two gestures of an item of the review, under its card and at the bottom of its fiche: side by
 * side, one above the other when the accessibility sizes leave no room.
 */
export function ItemButtons({ onCorrect, onPass }: ItemProps) {
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  const fill = accessibilitySize ? 'grow' : 'equal';
  return (
    <View
      style={[
        styles.row,
        { columnGap: theme.spacing.sm, flexWrap: accessibilitySize ? 'wrap' : 'nowrap' },
      ]}
    >
      <Button label={deckTexts.correct} kind="secondary" fill={fill} onPress={onCorrect} />
      <Button label={deckTexts.pass} fill={fill} onPress={onPass} />
    </View>
  );
}

type ProposalProps = {
  /** Accepted, renamed or merged on this screen. */
  treated: boolean;
  onPass: () => void;
};

/** What goes on from a proposal: « Plus tard » while it is untreated, « Suivante » once it is. */
export function ProposalButton({ treated, onPass }: ProposalProps) {
  return treated ? (
    <Button label={deckTexts.next} onPress={onPass} />
  ) : (
    <Button label={deckTexts.later} kind="secondary" onPress={onPass} />
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
});
