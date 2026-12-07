import { Pressable, StyleSheet } from 'react-native';

import { Icon, type IconName } from './Icon';
import { ThemedText } from './ThemedText';
import { useTheme } from './theme/useTheme';

type Props = {
  label: string;
  onPress: () => void;
  /** Drawn instead of the label, which then only names the button. */
  icon?: IconName;
  bold?: boolean;
  /** Muted, and does nothing (« Créer » while the name is blank). */
  disabled?: boolean;
  /** A chevron before the label: back to the view before, inside the same sheet. */
  back?: boolean;
};

/**
 * A button of a native header, 44 points: the bar does not grow with the text size. Its icon keeps
 * its size; its text follows the text size (specs/app-shell) up to what the bar holds.
 */
export function HeaderButton({
  label,
  onPress,
  icon,
  bold = false,
  disabled = false,
  back = false,
}: Props) {
  const theme = useTheme();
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
          gap: theme.spacing.xxs,
          minWidth: theme.sizes.target,
          minHeight: theme.sizes.target,
          maxHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.xs,
        },
      ]}
    >
      {icon === undefined ? (
        <>
          {back ? <Icon name="chevron.left" size="body" color="accent" fixed /> : null}
          <ThemedText
            color={disabled ? 'textMuted' : 'accent'}
            weight={bold ? 'semibold' : 'regular'}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={styles.label}
          >
            {label}
          </ThemedText>
        </>
      ) : (
        <Icon name={icon} size="body" color="text" fixed />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  // The bar keeps the width of the text before it is reduced.
  label: {
    textAlign: 'center',
  },
});
