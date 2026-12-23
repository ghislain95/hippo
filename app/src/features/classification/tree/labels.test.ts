import { itemCount } from '@/ui/itemCount';

import { menuTitle, rowLabel } from './labels';

describe('itemCount', () => {
  test.each([
    [0, '0 élément'],
    [1, '1 élément'],
    [2, '2 éléments'],
    [42, '42 éléments'],
  ])('%i', (count, expected) => {
    expect(itemCount(count)).toBe(expected);
  });
});

describe('rowLabel', () => {
  test('joins the parts that are there', () => {
    expect(rowLabel(['Kubernetes', 'dans Infra & DevOps', null, undefined, '', '3 éléments'])).toBe(
      'Kubernetes, dans Infra & DevOps, 3 éléments',
    );
  });
});

describe('menuTitle', () => {
  const reason = 'Plusieurs éléments portent sur les conteneurs.';

  test.each<
    [
      string,
      { status: string; proposal_reason: string | null },
      'Proposée' | 'Proposé',
      string | undefined,
    ]
  >([
    [
      'a proposed category with its reason',
      { status: 'proposed', proposal_reason: reason },
      'Proposée',
      `Proposée par l'IA : « ${reason} »`,
    ],
    [
      'a proposed type with its reason',
      { status: 'proposed', proposal_reason: reason },
      'Proposé',
      `Proposé par l'IA : « ${reason} »`,
    ],
    [
      'a proposal without reason',
      { status: 'proposed', proposal_reason: null },
      'Proposée',
      undefined,
    ],
    [
      'an active one keeps no title',
      { status: 'active', proposal_reason: reason },
      'Proposé',
      undefined,
    ],
  ])('%s', (_name, row, proposed, expected) => {
    expect(menuTitle(row, proposed)).toBe(expected);
  });
});
