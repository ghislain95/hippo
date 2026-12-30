// The texts of the two tanks and of the budget alert (settings design D3, D4; bare-screens design D5).
// Pure: no React.
import type { components } from '@/api/schema.gen';
import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { formatAgo, formatNextMonthStart } from '@/ui/dates';
import { itemCount } from '@/ui/itemCount';

type Stats = components['schemas']['Stats'];
type Cost = Pick<Stats, 'month_cost_usd' | 'monthly_budget_usd'>;

export const analysisTexts = {
  /** What both are called where there is no figure. */
  title: 'Analyse',
  queue: 'File de la nuit',
  cost: 'Coût du mois',
  /** Under the number of the queue. */
  queueCaption: 'à ranger cette nuit',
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

/** « sur 5 $ », after the cost. */
const ofBudget = (stats: Cost) => `sur ${formatBudget(stats.monthly_budget_usd)}`;

/** Under the cost: « sur 5 $ ce mois-ci ». */
export function costCaption(stats: Cost): string {
  return `${ofBudget(stats)} ce mois-ci`;
}

/** What VoiceOver reads of the queue: « File de la nuit : 7 éléments ». */
export function queueLabel(size: number): string {
  return `${analysisTexts.queue} : ${itemCount(size)}`;
}

/**
 * How full the tank of the night is, from 0 to 1: a queue has no most, so it is never full and only says
 * « more » or « less » (bare-screens design D5).
 */
export function queueLevel(size: number): number {
  return size / (size + 10);
}

/** The share of the budget spent, in whole percents, at most 100; a budget of 0 is full. */
export function costPercent(stats: Cost): number {
  const { month_cost_usd: cost, monthly_budget_usd: budget } = stats;
  const ratio = budget > 0 ? Math.min(1, Math.max(0, cost / budget)) : 1;
  return Math.round(ratio * 100);
}

/** What VoiceOver reads of the cost, with plain spaces; its share of the budget is read as a value. */
export function costLabel(stats: Cost): string {
  return `${analysisTexts.cost} : ${formatUsd(stats.month_cost_usd)} ${ofBudget(stats)}`.replaceAll(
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
