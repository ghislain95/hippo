import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

/** The bottom of an event, under a line: side by side, or one under the other at the large sizes. */
export function KeepBox({
  children,
  testID = 'keep-row',
}: {
  children: ReactNode;
  /** `follow-box` for « Suivre » (news-follow design D14). */
  testID?: string;
}) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  return (
    <View
      testID={testID}
      style={[
        large ? styles.column : styles.row,
        {
          columnGap: theme.spacing.md,
          rowGap: theme.spacing.xs,
          marginTop: theme.spacing.sm,
          paddingTop: theme.spacing.md,
          borderTopColor: theme.colors.border,
        },
        styles.line,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  column: {
    alignItems: 'flex-start',
    flexDirection: 'column',
  },
});
