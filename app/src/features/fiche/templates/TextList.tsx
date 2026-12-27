import { Inked, InkedColumn } from '@/ui/motion/Inked';
import { useTheme } from '@/ui/theme/useTheme';

import { BulletRow } from './BulletRow';
import { FicheText } from './FicheText';

type Props = {
  items: readonly string[];
};

/** A list of fiche texts, in its order, each after a bullet. */
export function TextList({ items }: Props) {
  const theme = useTheme();
  return (
    <InkedColumn style={{ gap: theme.spacing.sm }}>
      {items.map((item, index) => (
        <Inked key={index}>
          <BulletRow>
            <FicheText text={item} />
          </BulletRow>
        </Inked>
      ))}
    </InkedColumn>
  );
}
