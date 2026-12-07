import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { FicheText } from './FicheText';

type Props = {
  items: readonly string[];
};

/** A list of fiche texts, in its order, each after a bullet. */
export function TextList({ items }: Props) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      {items.map((item, index) => (
        <View key={index} style={[styles.row, { gap: theme.spacing.sm }]}>
          <ThemedText color="textMuted" importantForAccessibility="no">
            •
          </ThemedText>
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
