import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  /** Its number, its bullet or its icon. */
  mark: ReactNode;
  children: ReactNode;
  gap?: 'sm' | 'md';
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * A text after its mark, or under it at the accessibility text sizes, where the column of the mark
 * would leave it a few letters a line (RG-42).
 */
export function MarkedRow({ mark, children, gap = 'md', testID, style }: Props) {
  const theme = useTheme();
  const above = useAccessibilityTextSize();
  return (
    <View
      testID={testID}
      style={[
        above ? styles.above : styles.beside,
        { gap: theme.spacing[above ? 'xs' : gap] },
        style,
      ]}
    >
      {mark}
      <View style={above ? styles.wide : styles.rest}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  beside: {
    alignItems: 'flex-start',
    flexDirection: 'row',
  },
  above: {
    alignItems: 'flex-start',
    flexDirection: 'column',
  },
  rest: {
    flex: 1,
  },
  wide: {
    alignSelf: 'stretch',
  },
});
