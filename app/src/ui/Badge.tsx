import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Icon, type IconName } from './Icon';
import { ThemedText } from './ThemedText';
import type { TextColorName } from './theme/theme';
import { useTheme } from './theme/useTheme';
import { usePillRadius } from './usePillRadius';

type Props = {
  label: string;
  color: TextColorName;
  icon?: IconName;
  dashed?: boolean;
};

const BORDER = 1;
/** The height of a line, in sizes of its text: a little more than iOS's own. */
const LINE = 1.2;

/** The height of a badge: kept where one comes and goes, so that nothing around it moves. */
export function useBadgeHeight(): number {
  const { spacing, textSizes } = useTheme();
  const { fontScale } = useWindowDimensions();
  return LINE * textSizes.caption * fontScale + 2 * (spacing.xxs + BORDER);
}

/**
 * A badge of a card: on the surface, with a border. On its own tint, its text would lose its
 * contrast (library design D7).
 */
export function Badge({ label, color, icon, dashed = false }: Props) {
  const theme = useTheme();
  const borderRadius = usePillRadius();
  return (
    <View
      style={[
        styles.badge,
        {
          gap: theme.spacing.xs,
          paddingHorizontal: theme.spacing.sm,
          paddingVertical: theme.spacing.xxs,
          borderRadius,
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
    borderWidth: BORDER,
  },
});
