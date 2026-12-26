import { StyleSheet, View } from 'react-native';

import { markedCard } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { useTheme } from '@/ui/theme/useTheme';

import { FicheText } from './FicheText';
import { MarkedRow } from './MarkedRow';

type Props = {
  items: readonly string[];
};

/**
 * The warnings of a tip and the pitfalls of an article (H1, E1): each text in its own box, tinted and
 * edged with the warning colour, in its order.
 */
export function WarningList({ items }: Props) {
  const theme = useTheme();
  const { ground, edge } = markedCard(theme.colors.warning, theme.colors.surface);
  return (
    <View style={{ gap: theme.spacing.sm }}>
      {items.map((item, index) => (
        <MarkedRow
          key={index}
          testID="fiche-warning"
          mark={<Icon name="exclamationmark.triangle.fill" size="callout" color="warning" />}
          style={{
            paddingVertical: theme.spacing.md,
            paddingHorizontal: theme.spacing.lg,
            borderRadius: theme.radius.card,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: edge,
            backgroundColor: ground,
          }}
        >
          <FicheText text={item} size="callout" />
        </MarkedRow>
      ))}
    </View>
  );
}
