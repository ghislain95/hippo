import tokens from '@/ui/theme/tokens.json';

/**
 * The least width of a tile beside another, at the default text size: « 9999 éléments » and an arrow,
 * and words of some fifteen letters.
 */
const NARROWEST = 142;

/**
 * How many tiles stand on a line of the shelves (library-tiles design D1): two where each has the
 * room its texts need, one otherwise. Pure. Not asked at the accessibility sizes, where the roots are
 * rows.
 */
export function columnsFor(width: number, fontScale: number): 1 | 2 {
  const { lg: edge, md: between } = tokens.spacing;
  return (width - 2 * edge - between) / 2 >= NARROWEST * fontScale ? 2 : 1;
}
