import { aStats } from '@/testing/fakeStats';

import {
  budgetAlertText,
  costLabel,
  costPercent,
  costText,
  formatUsd,
  queueText,
  statsAgeText,
} from './statsText';

const at = (date: string) => Date.parse(date);
/** The text as drawn: a no-break space before `$` and `%`. */
const drawn = (text: string) => text.replaceAll(' $', ' $');

describe('The cost of the month is written to the cent', () => {
  test.each([
    [1.2391, '1,24 $'],
    [5.02, '5,02 $'],
    [0, '0,00 $'],
    [0.005, '0,01 $'],
    [12.5, '12,50 $'],
  ])('%d dollars', (amount, expected) => {
    expect(formatUsd(amount)).toBe(drawn(expected));
  });

  test('the cost over a whole budget, without its decimals', () => {
    expect(costText(aStats({ month_cost_usd: 1.2391, monthly_budget_usd: 5 }))).toBe(
      drawn('1,24 $ sur 5 $'),
    );
  });

  test('a budget with cents keeps them', () => {
    expect(costText(aStats({ month_cost_usd: 1, monthly_budget_usd: 7.5 }))).toBe(
      drawn('1,00 $ sur 7,50 $'),
    );
  });
});

describe('The queue counts its items', () => {
  test.each([
    [0, '0 élément'],
    [1, '1 élément'],
    [7, '7 éléments'],
  ])('%d in the queue', (size, expected) => {
    expect(queueText(size)).toBe(expected);
  });
});

describe('The gauge is the share of the budget spent, at most full', () => {
  test.each([
    [1.2391, 5, 25],
    [0, 5, 0],
    [5, 5, 100],
    [5.02, 5, 100],
    [0, 0, 100],
    [0.4, 0, 100],
  ])('%d spent of %d', (cost, budget, percent) => {
    expect(costPercent(aStats({ month_cost_usd: cost, monthly_budget_usd: budget }))).toBe(percent);
  });

  test('VoiceOver reads the cost and the gauge, with plain spaces', () => {
    expect(costLabel(aStats({ month_cost_usd: 1.2391, monthly_budget_usd: 5 }))).toBe(
      'Coût du mois : 1,24 $ sur 5 $, 25 %',
    );
  });
});

describe('The figures of the session are dated', () => {
  test.each([
    ['2026-12-03T09:48:00+01:00', 'Chiffres lus il y a 12 min.'],
    ['2026-12-03T10:00:00+01:00', "Chiffres lus à l'instant."],
    ['2026-12-03T08:05:00+01:00', 'Chiffres lus à 08:05.'],
    ['2026-12-02T10:05:00+01:00', 'Chiffres lus hier à 10:05.'],
  ])('figures read at %s', (answeredAt, expected) => {
    expect(statsAgeText(at(answeredAt), at('2026-12-03T10:00:00+01:00'))).toBe(expected);
  });
});

describe('The budget alert names the next month', () => {
  test('on 7 December, January', () => {
    expect(budgetAlertText(at('2026-12-07T10:00:00+01:00'))).toBe(
      "Plus aucune analyse jusqu'au 1er janvier. Les éléments restent dans la file.",
    );
  });
});
