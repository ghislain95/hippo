import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

/** The circled number of a step (a tutorial's, a tip's, a recipe's). */
export function StepNumber({ number }: { number: number }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.number,
        {
          minWidth: theme.sizes.swatch,
          minHeight: theme.sizes.swatch,
          borderRadius: theme.radius.pill,
          borderColor: theme.colors.accent,
        },
      ]}
    >
      <ThemedText testID="fiche-step-number" size="callout" weight="bold" color="accent">
        {String(number)}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  number: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
});
