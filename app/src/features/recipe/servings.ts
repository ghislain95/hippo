import { NO_BREAK_SPACE } from '@/features/library/itemText';

import { isPlainRest } from './quantity';
import { matchAt, readAmount, withPlainSpaces } from './reading';
import { agree } from './words';

/** What a recipe is written for, when it is one number: « 4 personnes », « 12 cookies ». */
export type Servings = {
  count: number;
  /** « personnes »; empty for « Pour 4 ». */
  unit: string;
};

const FOR_ABOUT = /(?:pour +)?(?:environ +|env\.? *|~ *)?/iy;

/** The portions of a recipe (design D3); null when they are absent or not one number. */
export function readServings(text: string | null): Servings | null {
  const plain = withPlainSpaces(text ?? '').trim();
  const amount = readAmount(plain, matchAt(FOR_ABOUT, plain, 0)?.[0].length ?? 0);
  if (amount === null || amount.high !== null || amount.ambiguous) {
    return null;
  }
  const rest = plain.slice(amount.end);
  return amount.sound && Number.isInteger(amount.low) && isPlainRest(rest)
    ? { count: amount.low, unit: rest.trim() }
    : null;
}

/** The unit agrees with its number: « 1 personne ». */
export function servingsText({ count, unit }: Servings, portions: number): string {
  if (unit === '') {
    return String(portions);
  }
  const several = portions >= 2;
  const agreed = several === count >= 2 ? unit : agree(unit, several);
  return `${portions}${NO_BREAK_SPACE}${agreed}`;
}

/** What the quantities are multiplied by when the portions are not one number. */
const MULTIPLIERS = [1 / 2, 1, 2, 3, 4];

/** The portions at which the recipe is as written: its number, or « × 1 ». */
export function originalPortions(servings: Servings | null): number {
  return servings?.count ?? 1;
}

/**
 * The portions at which a recipe kept in the shopping list is shown (shopping-list design D6); null
 * when the control cannot say them, the fiche having changed since.
 */
export function keptPortions(
  servings: Servings | null,
  { portions, factor }: { portions: number | null; factor: number },
): number | null {
  if (servings !== null) {
    return portions;
  }
  return MULTIPLIERS.includes(factor) ? factor : null;
}

/** The portions one press further; the same at the last ones. */
export function nextPortions(
  servings: Servings | null,
  portions: number,
  direction: 'less' | 'more',
): number {
  if (servings === null) {
    const at = MULTIPLIERS.indexOf(portions) + (direction === 'more' ? 1 : -1);
    return MULTIPLIERS[at] ?? portions;
  }
  const { count } = servings;
  // Nobody makes 13 cookies.
  const step = count < 12 ? 1 : Math.round(count / 4);
  // Counted from the recipe: after a bound cut a step short, the same steps come back to it.
  const steps = (portions - count) / step;
  const next = direction === 'more' ? Math.floor(steps) + 1 : Math.ceil(steps) - 1;
  return Math.min(Math.max(count + next * step, 1), count * 10);
}
