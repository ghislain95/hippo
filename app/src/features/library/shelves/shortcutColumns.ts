import tokens from '@/ui/theme/tokens.json';

/** The width « En cours » needs at the default text size, the longest name, with iOS set to bold text. */
const LONGEST_NAME = 55;

/**
 * How many shortcuts stand on a line (library-tiles): four where each name has its room, two otherwise,
 * so that no name is cut in the middle of the word. Pure. Not asked at the accessibility sizes, where
 * each has its own line.
 */
export function shortcutColumns(width: number, fontScale: number): 2 | 4 {
  const { lg: edge, sm } = tokens.spacing;
  const inside = (width - 2 * edge - 3 * sm) / 4 - 2 * sm;
  return inside >= LONGEST_NAME * fontScale ? 4 : 2;
}
