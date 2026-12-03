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
};

/**
 * A button of a native header, 44 points: the bar does not grow with the text size. Its icon keeps
 * its size; its text follows the text size (specs/app-shell) up to what the bar holds.
 */
export function HeaderButton({ label, onPress, icon, bold = false }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.button,
        {
          minWidth: theme.sizes.target,
          minHeight: theme.sizes.target,
          maxHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.xs,
        },
      ]}
    >
      {icon === undefined ? (
        <ThemedText
          color="accent"
          weight={bold ? 'semibold' : 'regular'}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={styles.label}
        >
          {label}
        </ThemedText>
      ) : (
        <Icon name={icon} size="body" color="text" fixed />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The bar keeps the width of the text before it is reduced.
  label: {
    textAlign: 'center',
  },
});
