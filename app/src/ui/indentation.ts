import { useAccessibilityTextSize } from './textScale';
import { useTheme } from './theme/useTheme';

/** The fifth level is the last one set in further: beyond, too little room is left for a name. */
const DEEPEST = 4;

/**
 * Where a row of a list of categories starts, from how many categories are above it
 * (category-levels design D9). By a smaller step at the accessibility text sizes: the larger one
 * leaves so little room that words break in the middle.
 */
export function useIndentation(depth: number): number {
  const { spacing } = useTheme();
  const step = useAccessibilityTextSize() ? spacing.sm : spacing.xl;
  return spacing.lg + Math.min(depth, DEEPEST) * step;
}
