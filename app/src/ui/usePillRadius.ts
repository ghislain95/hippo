import { useAccessibilityTextSize } from './textScale';
import { useTheme } from './theme/useTheme';

/**
 * The corners of a pill that bears a text of any length. At the accessibility text sizes it can take
 * two lines, whose first letters round ends would cut: it has the corners of a card there.
 */
export function usePillRadius(): number {
  const { radius } = useTheme();
  return useAccessibilityTextSize() ? radius.card : radius.pill;
}
