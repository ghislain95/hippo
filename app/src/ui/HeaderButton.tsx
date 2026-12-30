import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Icon } from './Icon';
import { Turned } from './motion/Turned';
import { ThemedText } from './ThemedText';
import { themeFor } from './theme/theme';
import { useTheme } from './theme/useTheme';

type Props = {
  label: string;
  onPress: () => void;
  bold?: boolean;
  /** Muted, and does nothing (« Créer » while the name is blank). */
  disabled?: boolean;
  /** A chevron before the label: back to the view before, inside the same sheet. */
  back?: boolean;
  /** What the bar is over, when that is not the page: a night sky is dark in the light theme too. */
  ground?: 'light' | 'dark';
  /**
   * What is written on a surface of colour under the bar (`categoryFill`, `on`). Disabled, it keeps it,
   * the only one readable there, and is no longer bold.
   */
  colour?: string;
};

/**
 * The widest a text button may be, as a share of the bar: one on each side leaves the title its
 * room. Wider, iOS folds the right one into a « … » that opens nothing (a custom view has no menu).
 * A back button names the view before, which is longer, and faces a short « OK » at most.
 */
const WIDEST_TEXT = 0.3;
const WIDEST_BACK = 0.45;

/**
 * A text button of a sheet's native header, 44 points: the bar does not grow with the text size. Its
 * text follows it (specs/app-shell) up to what the bar holds, its chevron keeps its size. An icon of a
 * bar over a list is a `headerIcon`. Under a finger, what is written is paler, never the button itself:
 * iOS may have it on glass.
 */
export function HeaderButton({
  label,
  onPress,
  bold = false,
  disabled = false,
  back = false,
  ground,
  colour: written,
}: Props) {
  const theme = useTheme();
  const { colors } = ground === undefined ? theme : themeFor(ground);
  const colour = written ?? (disabled ? colors.textMuted : colors.accent);
  const { width } = useWindowDimensions();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        {
          minWidth: theme.sizes.target,
          minHeight: theme.sizes.target,
          maxHeight: theme.sizes.target,
          maxWidth: width * (back ? WIDEST_BACK : WIDEST_TEXT),
          paddingHorizontal: theme.spacing.xs,
        },
      ]}
    >
      {({ pressed }) => (
        <View
          testID="header-button-content"
          style={[styles.content, { gap: theme.spacing.xxs, opacity: pressed ? 0.6 : 1 }]}
        >
          {back ? (
            <Icon name="chevron.left" size="body" tintColor={written ?? colors.accent} fixed />
          ) : null}
          <Turned face={disabled} style={styles.text}>
            <ThemedText
              weight={bold && !(disabled && written !== undefined) ? 'semibold' : 'regular'}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.label, { color: colour }]}
            >
              {label}
            </ThemedText>
          </Turned>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  text: {
    alignItems: 'center',
    flexShrink: 1,
  },
  // The bar keeps the width of the text before it is reduced.
  label: {
    textAlign: 'center',
  },
});
