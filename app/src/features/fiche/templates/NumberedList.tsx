import { Inked, InkedColumn } from '@/ui/motion/Inked';
import { useTheme } from '@/ui/theme/useTheme';

import { FicheText } from './FicheText';
import type { TextEdit } from './inlineText';
import { MarkedRow } from './MarkedRow';
import { StepNumber } from './StepNumber';

type Props = {
  items: readonly string[];
  /** As `FicheText`. */
  editsOf?: (plain: string) => readonly TextEdit[];
};

/** A list of fiche texts, in its order, each after its circled number from 1. */
export function NumberedList({ items, editsOf }: Props) {
  const theme = useTheme();
  return (
    <InkedColumn style={{ gap: theme.spacing.md }}>
      {items.map((item, index) => (
        <Inked key={index}>
          <MarkedRow mark={<StepNumber number={index + 1} />}>
            <FicheText text={item} editsOf={editsOf} />
          </MarkedRow>
        </Inked>
      ))}
    </InkedColumn>
  );
}
