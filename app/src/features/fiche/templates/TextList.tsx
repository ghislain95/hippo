import { Inked, InkedColumn } from '@/ui/motion/Inked';
import { useTheme } from '@/ui/theme/useTheme';

import { BulletRow } from './BulletRow';
import { PassageEntry } from './PassageEntry';
import { PassageText } from './PassageText';
import { useRows } from './rows';

type Props = {
  items: readonly string[];
  /** Its field, in a fiche whose passages can be changed. */
  at?: string;
};

/** A list of fiche texts, in its order, each after a bullet. */
export function TextList({ items, at }: Props) {
  const theme = useTheme();
  const rows = useRows(at, items);
  return (
    <InkedColumn style={{ gap: theme.spacing.sm }}>
      {rows.map((row) => (
        <Inked key={row.key}>
          <PassageEntry row={row}>
            <BulletRow>
              <PassageText row={row} />
            </BulletRow>
          </PassageEntry>
        </Inked>
      ))}
    </InkedColumn>
  );
}
