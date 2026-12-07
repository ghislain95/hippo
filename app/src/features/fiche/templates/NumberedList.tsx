import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/ui/theme/useTheme';

import { FicheText } from './FicheText';
import { StepNumber } from './StepNumber';

type Props = {
  items: readonly string[];
};

/** A list of fiche texts, in its order, each after its circled number from 1. */
export function NumberedList({ items }: Props) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.md }}>
      {items.map((item, index) => (
        <View key={index} style={[styles.row, { gap: theme.spacing.md }]}>
          <StepNumber number={index + 1} />
          <View style={styles.text}>
            <FicheText text={item} />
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
