import type { ReactNode, Ref } from 'react';
import { StyleSheet, useWindowDimensions, View, type ViewInstance } from 'react-native';

import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  children: ReactNode;
  /** Read at once by VoiceOver under this label, which may take its focus; else text by text. */
  label?: string;
  ref?: Ref<ViewInstance>;
};

/**
 * The text beside the controls of an event. It takes what they leave, and sends the last of them
 * under it rather than being crushed into a few letters per line.
 */
export function KeepText({ children, label, ref }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const { fontScale } = useWindowDimensions();
  return (
    <View
      ref={ref}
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
