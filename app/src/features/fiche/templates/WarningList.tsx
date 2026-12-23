import { View } from 'react-native';

import { tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { useTheme } from '@/ui/theme/useTheme';

import { FicheText } from './FicheText';
import { MarkedRow } from './MarkedRow';

type Props = {
  items: readonly string[];
};

/** How much a warning tints its box: under `MAX_TINT`, its text keeps its contrast. */
const WARNING_TINT = 0.1;

/**
 * The warnings of a tip and the pitfalls of an article (H1, E1): each text in its own warning-tinted
 * box, in its order.
 */
export function WarningList({ items }: Props) {
  const theme = useTheme();
  const background = tint(theme.colors.warning, theme.colors.surface, WARNING_TINT);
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
            backgroundColor: background,
          }}
        >
          <FicheText text={item} size="callout" />
        </MarkedRow>
      ))}
    </View>
  );
}
