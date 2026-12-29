import { Inked, InkedColumn } from '@/ui/motion/Inked';
import { useTheme } from '@/ui/theme/useTheme';

import type { TextEdit } from './inlineText';
import { MarkedRow } from './MarkedRow';
import { PassageEntry } from './PassageEntry';
import { PassageText } from './PassageText';
import { useRows } from './rows';
import { StepNumber } from './StepNumber';

type Props = {
  items: readonly string[];
  /** Its field, in a fiche whose passages can be changed. */
  at?: string;
  /** As `FicheText`. */
  editsOf?: (plain: string) => readonly TextEdit[];
  /** As `PassageText`. */
  writtenFor?: string | null;
};

/** A list of fiche texts, in its order, each after its circled number from 1; none for a removed one. */
export function NumberedList({ items, at, editsOf, writtenFor }: Props) {
  const theme = useTheme();
  const rows = useRows(at, items);
  return (
    <InkedColumn style={{ gap: theme.spacing.md }}>
      {rows.map((row) => (
        <Inked key={row.key}>
          <PassageEntry row={row}>
            <MarkedRow mark={<StepNumber number={(row.entry ?? 0) + 1} />}>
              <PassageText row={row} editsOf={editsOf} writtenFor={writtenFor} />
            </MarkedRow>
          </PassageEntry>
        </Inked>
      ))}
    </InkedColumn>
  );
}
