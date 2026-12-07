// The texts of « Analyse » and of the budget alert (settings design D3, D4; mockups S1 to S4).
// Pure: no React.
import type { components } from '@/api/schema.gen';
import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { formatAgo, formatNextMonthStart } from '@/ui/dates';
import { itemCount } from '@/ui/itemCount';

type Stats = components['schemas']['Stats'];
type Cost = Pick<Stats, 'month_cost_usd' | 'monthly_budget_usd'>;

export const analysisTexts = {
  queue: 'File de la nuit',
  cost: 'Coût du mois',
} as const;

export const BUDGET_ALERT_TITLE = 'Budget du mois atteint';

function decimals(amount: number): string {
  return (Math.round(amount * 100) / 100).toFixed(2).replace('.', ',');
}

/** « 1,24 $ »: to the cent, a comma, the sign never alone on a line. */
export function formatUsd(amount: number): string {
  return `${decimals(amount)}${NO_BREAK_SPACE}$`;
}

/** A budget without its decimals when it is whole: « 5 $ ». */
function formatBudget(amount: number): string {
  return Number.isInteger(amount) ? `${amount}${NO_BREAK_SPACE}$` : formatUsd(amount);
}

/** « 1,24 $ sur 5 $ ». */
export function costText(stats: Cost): string {
  return `${formatUsd(stats.month_cost_usd)} sur ${formatBudget(stats.monthly_budget_usd)}`;
}

/** « 1 élément », « 7 éléments ». */
export function queueText(size: number): string {
  return itemCount(size);
}

/** The share of the budget spent, in whole percents, at most 100; a budget of 0 is full. */
export function costPercent(stats: Cost): number {
  const { month_cost_usd: cost, monthly_budget_usd: budget } = stats;
  const ratio = budget > 0 ? Math.min(1, Math.max(0, cost / budget)) : 1;
  return Math.round(ratio * 100);
}

/** What VoiceOver reads of the cost and its gauge, with plain spaces. */
export function costLabel(stats: Cost): string {
  return `${analysisTexts.cost} : ${costText(stats)}, ${costPercent(stats)} %`.replaceAll(
    NO_BREAK_SPACE,
    ' ',
  );
}

/** The age of the figures shown without a newer answer: « Chiffres lus il y a 12 min. ». */
export function statsAgeText(answeredAt: number, now: number): string {
  return `Chiffres lus ${formatAgo(answeredAt, now)}.`;
}

/** The text of the budget alert, the month in Paris time (RG-81). */
export function budgetAlertText(now: number): string {
  return `Plus aucune analyse jusqu'au ${formatNextMonthStart(now)}. Les éléments restent dans la file.`;
}
