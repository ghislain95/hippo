import { View } from 'react-native';

import { useTheme } from '@/ui/theme/useTheme';

import { isShown } from '../texts';
import { PassageEntry } from './PassageEntry';
import { PassageText, type PassageTextProps } from './PassageText';
import { useRows, useRowsAt } from './rows';

type Props = {
  /** Its path in the fiche. */
  at: string;
  /** As its user reads it; null or empty once there is none. */
  text: string | null;
  /** As `PassageEntry`. */
  aside?: number;
} & Omit<PassageTextProps, 'row'>;

const NONE: readonly string[] = [];

/** Whether a text on its own has something to draw: its words, or « Passage retiré ». */
export function useHasProse(): (at: string, text: string | null) => boolean {
  const rowsAt = useRowsAt();
  return (at, text) => isShown(text) || rowsAt(at).some(({ entry }) => entry === null);
}

/** A text of a fiche on its own, outside a list; what its user added there is a paragraph more. */
export function FicheProse({ at, text, aside, ...look }: Props) {
  const { spacing } = useTheme();
  const rows = useRows(at, isShown(text) ? [text] : NONE).filter(
    (row) => row.entry === null || isShown(row.text),
  );
  const drawn = rows.map((row) => (
    <PassageEntry key={row.key} row={row} aside={aside}>
      <PassageText row={row} {...look} />
    </PassageEntry>
  ));
  return drawn.length < 2 ? drawn : <View style={{ gap: spacing.md }}>{drawn}</View>;
}
