import { StyleSheet } from 'react-native';

import { markedCard } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { Inked, InkedColumn } from '@/ui/motion/Inked';
import { useTheme } from '@/ui/theme/useTheme';

import { MarkedRow } from './MarkedRow';
import { PassageEntry } from './PassageEntry';
import { PassageText } from './PassageText';
import { useRows } from './rows';

type Props = {
  items: readonly string[];
  /** Its field, in a fiche whose passages can be changed. */
  at?: string;
};

/**
 * The warnings of a tip and the pitfalls of an article (H1, E1): each text in its own box, tinted and
 * edged with the warning colour, in its order.
 */
export function WarningList({ items, at }: Props) {
  const theme = useTheme();
  const rows = useRows(at, items);
  const { ground, edge } = markedCard(theme.colors.warning, theme.colors.surface);
  return (
    <InkedColumn style={{ gap: theme.spacing.sm }}>
      {rows.map((row) => (
        <Inked key={row.key}>
          <PassageEntry row={row}>
            <MarkedRow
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
              <PassageText row={row} size="callout" />
            </MarkedRow>
          </PassageEntry>
        </Inked>
      ))}
    </InkedColumn>
  );
}
