import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useShadow } from '@/ui/relief';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  /** Above the rows: a heading. */
  heading?: ReactNode;
  children: ReactNode;
};

/** A section of the shelves: its heading, if any, then its rows grouped on one raised surface. */
export function ShelfSection({ heading, children }: Props) {
  const theme = useTheme();
  const shadow = useShadow('row');
  return (
    <View style={{ gap: theme.spacing.xs }}>
      {heading}
      <View
        style={[
          styles.group,
          shadow,
          { borderRadius: theme.radius.card, backgroundColor: theme.colors.surface },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    overflow: 'hidden',
  },
});
