import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import type { ColorName } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  label: string;
  color: ColorName;
  icon?: IconName;
  dashed?: boolean;
};

/**
 * A badge of a card: on the surface, with a border. On its own tint, its text would lose its
 * contrast (library design D7).
 */
export function Badge({ label, color, icon, dashed = false }: Props) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.badge,
        {
          gap: theme.spacing.xs,
          paddingHorizontal: theme.spacing.sm,
          paddingVertical: theme.spacing.xxs,
          borderRadius: theme.radius.pill,
          borderColor: theme.colors[color],
          borderStyle: dashed ? 'dashed' : 'solid',
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      {icon === undefined ? null : <Icon name={icon} color={color} />}
      <ThemedText size="caption" weight="semibold" color={color}>
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    flexDirection: 'row',
    borderWidth: 1,
  },
});
