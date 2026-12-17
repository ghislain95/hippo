import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/ui/theme/useTheme';

import { FicheText } from './FicheText';
import type { TextEdit } from './inlineText';
import { StepNumber } from './StepNumber';

type Props = {
  items: readonly string[];
  /** As `FicheText`. */
  editsOf?: (plain: string) => readonly TextEdit[];
};

/** A list of fiche texts, in its order, each after its circled number from 1. */
export function NumberedList({ items, editsOf }: Props) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.md }}>
      {items.map((item, index) => (
        <View key={index} style={[styles.row, { gap: theme.spacing.md }]}>
          <StepNumber number={index + 1} />
          <View style={styles.text}>
            <FicheText text={item} editsOf={editsOf} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  text: {
    flex: 1,
  },
});
