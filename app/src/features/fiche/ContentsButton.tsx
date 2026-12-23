import { StyleSheet, useWindowDimensions } from 'react-native';

import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { useTheme } from '@/ui/theme/useTheme';

import { useLive, type Live } from './live';
import { contentsButtonLabel } from './texts';

/** Its side: an icon that follows the text size, and the air around it. Known before any layout. */
export function useContentsButtonSize(): number {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  return Math.ceil(theme.textSizes.subheading * fontScale) + 2 * theme.spacing.lg;
}

type Props = {
  /** How many sections it lists. */
  count: number;
  /** How far the fiche is read, for VoiceOver. */
  percent: Live<number>;
  onPress: () => void;
};

/** The round button that opens the « Sommaire », always at hand at the bottom of the fiche (RG-149). */
export function ContentsButton({ count, percent, onPress }: Props) {
  const theme = useTheme();
  const read = useLive(percent);
  const size = useContentsButtonSize();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={contentsButtonLabel(count, read)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          height: size,
          width: size,
          borderRadius: theme.radius.pill,
          borderColor: theme.colors.border,
          backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
        },
      ]}
    >
      <Icon name="list.bullet" size="subheading" color="accent" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
});
