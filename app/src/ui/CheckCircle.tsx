import { StyleSheet, View } from 'react-native';

import { Icon } from './Icon';
import { useTheme } from './theme/useTheme';

/** The circle of a row to tick: an ingredient, a line of the shopping list. Its row says the state. */
export function CheckCircle({ checked }: { checked: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.circle,
        {
          // The size of a step's circled number (`StepNumber`): one circle size per fiche.
          width: theme.sizes.swatch,
          height: theme.sizes.swatch,
          borderRadius: theme.radius.pill,
          borderColor: checked ? theme.colors.accent : theme.colors.textMuted,
          backgroundColor: checked ? theme.colors.accent : 'transparent',
        },
      ]}
    >
      {/* `fixed`, as the circle: a larger mark would cross it. */}
      {checked ? <Icon name="checkmark" size="callout" tintColor={theme.onAccent} fixed /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    // As `StepNumber`'s ring: the theme has no token for a line's width.
    borderWidth: 1.5,
  },
});
