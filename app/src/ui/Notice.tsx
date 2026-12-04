import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from './Icon';
import { ThemedText } from './ThemedText';
import { useTheme } from './theme/useTheme';

type Props = {
  icon?: IconName;
  text: string;
};

/** A discreet banner above a content. */
export function Notice({ icon, text }: Props) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={text}
      style={[
        styles.notice,
        {
          gap: theme.spacing.sm,
          padding: theme.spacing.md,
          borderRadius: theme.radius.control,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      {icon === undefined ? null : <Icon name={icon} size="callout" />}
      <ThemedText size="callout" style={styles.text}>
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    alignItems: 'center',
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
  },
  text: {
    flexShrink: 1,
  },
});
