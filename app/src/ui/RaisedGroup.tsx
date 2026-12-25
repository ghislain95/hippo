import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useShadow } from './relief';
import { useTheme } from './theme/useTheme';

type Props = { testID?: string; children: ReactNode };

/**
 * Rows that open something, together on one surface raised above the page (ink-relief): not one shadow a
 * row. A form or a sheet is flat: `RowGroup`.
 */
export function RaisedGroup({ testID, children }: Props) {
  const theme = useTheme();
  const shadow = useShadow('row');
  return (
    <View
      testID={testID}
      style={[
        styles.group,
        shadow,
        {
          borderRadius: theme.radius.card,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
