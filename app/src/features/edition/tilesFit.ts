import tokens from '@/ui/theme/tokens.json';

/** The width « précédents » needs at the default text size, the longest word, with iOS set to bold text. */
const LONGEST_WORD = 72;

/**
 * Whether this many tiles under the edition stand side by side: each has room for the longest word of
 * their names, so that none is cut in its middle. Pure. Not asked at the accessibility sizes, where each
 * has its own line.
 */
export function tilesFit(count: number, width: number, fontScale: number): boolean {
  const { lg: edge, sm, md } = tokens.spacing;
  const inside = (width - 2 * edge - (count - 1) * sm) / count - 2 * md;
  return inside >= LONGEST_WORD * fontScale;
}
