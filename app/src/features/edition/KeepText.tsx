import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  children: ReactNode;
  /** Read at once by VoiceOver under this label; else text by text. */
  label?: string;
};

/**
 * The text beside the controls of an event. It takes what they leave, and sends the last of them
 * under it rather than being crushed into a few letters per line.
 */
export function KeepText({ children, label }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const { fontScale } = useWindowDimensions();
  return (
    <View
      accessible={label !== undefined}
      accessibilityLabel={label}
      style={[
        large ? null : [styles.beside, { flexBasis: 2 * theme.sizes.target * fontScale }],
        { gap: theme.spacing.xxs },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  beside: {
    flexGrow: 1,
    flexShrink: 1,
  },
});
