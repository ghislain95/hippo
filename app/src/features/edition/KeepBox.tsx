import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { Entrance } from '@/ui/motion/Entrance';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

/** The bottom of an event, under a line: side by side, or one under the other at the large sizes. */
export function KeepBox({
  children,
  order,
  testID = 'keep-row',
}: {
  children: ReactNode;
  /** Its rank among the parts of its card, which enter in turn (`Entrance`). */
  order: number;
  /** `follow-box` for « Suivre » (news-follow design D14). */
  testID?: string;
}) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  return (
    <Entrance
      testID={testID}
      order={order}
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
    </Entrance>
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
