import { StyleSheet, View } from 'react-native';

import { contrast } from './colour';
import { Icon, type IconName } from './Icon';
import { useTheme } from './theme/useTheme';

type Props = {
  checked: boolean;
  /** The accent, or the colour of a category (`categoryColour`). */
  colour?: string;
  /** What it holds while it is not ticked, when a touch on it alone ticks it: a plus. */
  empty?: IconName;
};

/** The least contrast of the check mark on its circle, as of any drawing (WCAG 1.4.11). */
const MARK_CONTRAST = 3;

/**
 * The circle of a row to tick: an ingredient, a line of the shopping list, a category of an item.
 * Its row says the state.
 */
export function CheckCircle({ checked, colour, empty }: Props) {
  const theme = useTheme();
  const fill = colour ?? theme.colors.accent;
  // A colour chosen outside the palette may be as light as the mark.
  const mark = contrast(theme.onAccent, fill) >= MARK_CONTRAST ? theme.onAccent : theme.colors.text;
  const ring = colour ?? theme.colors.textMuted;
  const drawn = checked ? 'checkmark' : empty;
  return (
    <View
      testID="check-circle"
      style={[
        styles.circle,
        {
          // The size of a step's circled number (`StepNumber`): one circle size per fiche.
          width: theme.sizes.swatch,
          height: theme.sizes.swatch,
          borderRadius: theme.radius.pill,
          borderColor: checked ? fill : ring,
          backgroundColor: checked ? fill : 'transparent',
        },
      ]}
    >
      {/* `fixed`, as the circle: a larger mark would cross it. */}
      {drawn === undefined ? null : (
        <Icon name={drawn} size="callout" tintColor={checked ? mark : ring} fixed />
      )}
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
