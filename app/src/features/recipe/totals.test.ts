// What several quantities come to (shopping-list design D4): added on the exact amounts, rounded
// once, and what is bought whole rounded up.
import { needsMore, quantityKind, totalText, type Share } from './quantity';

const plain = (text: string) => text.replace(/\u00a0/g, ' ');
const share = ([text, factor]: readonly [string, number]): Share => ({ text, factor });
const toBuy = (...shares: (readonly [string, number])[]) =>
  plain(totalText(shares.map(share), { toBuy: true }));
const exact = (...shares: (readonly [string, number])[]) =>
  plain(totalText(shares.map(share), { toBuy: false }));

describe('Quantities that can be added have the same kind', () => {
  test.each([
    ['200 g', '1 kg'],
    ['20 cl', '1 l'],
    ['1 gousse', '3 gousses'],
    ['1', 'trois'],
    ['1 c. à soupe', '2 cuillères à soupe'],
    ['1 c. à soupe', '1 cs'],
    ['1 c. à café', '2 cuillerées à café'],
    ['1 boîte de 400 g', '2 boîtes de 400 g'],
    ['une pincée', 'Une pincée'],
  ])('%s and %s', (one, other) => {
    expect(quantityKind(one)).toBe(quantityKind(other));
  });

  test.each([
    ['200 g', '20 cl'],
    ['200 g', '2 c. à soupe'],
    ['1 c. à café', '1 c. à soupe'],
    ['1', '1 gousse'],
    ['1 boîte de 400 g', '1 boîte de 800 g'],
    ['une pincée', 'un filet'],
    ['1 boîte (400 g)', '1 boîte de 400 g'],
  ])('%s and %s have not', (one, other) => {
    expect(quantityKind(one)).not.toBe(quantityKind(other));
  });
});

describe('A total is added on the exact amounts', () => {
  test.each([
    [[['200 g', 1]], '200 g'],
    [[['200 g', 1.5]], '300 g'],
    [
      [
        ['800 g', 1],
        ['0,5 kg', 1],
      ],
      '1,3 kg',
    ],
    // 33.33 three times: rounded one by one, they would come to 99.
    [
      [
        ['100 g', 1 / 3],
        ['100 g', 1 / 3],
        ['100 g', 1 / 3],
      ],
      '100 g',
    ],
    [
      [
        ['1 c. à soupe', 1],
        ['1/2 cuillère à soupe', 1],
      ],
      '1 ½ c. à soupe',
    ],
    [
      [
        ['2 à 3 c. à soupe', 1],
        ['1 c. à soupe', 1],
      ],
      '3 à 4 c. à soupe',
    ],
    [
      [
        ['500 g égouttés', 1],
        ['200 g', 1],
      ],
      '700 g',
    ],
    [
      [
        ['une pincée', 1],
        ['une pincée', 2],
      ],
      '2 × une pincée',
    ],
  ] as const)('%j is %s', (shares, total) => {
    expect(toBuy(...shares)).toBe(total);
    expect(exact(...shares)).toBe(total);
  });
});

describe('What is bought whole is rounded up', () => {
  test.each([
    [[['3', 1.5]], '5', '4 ½'],
    [[['1/2', 1]], '1', '1/2'],
    [[['1 gousse', 1.5]], '2 gousses', '1 ½ gousse'],
    [[['1 botte', 0.5]], '1 botte', '½ botte'],
    [[['1 boîte de 400 g', 1.25]], '2 boîtes de 400 g', '1 ¼ boîte de 400 g'],
    [[['2 à 3 gousses', 1.5]], '3 à 5 gousses', '3 à 4 ½ gousses'],
    [[['3 à 4', 0.3]], '1 à 2', '1 à 1 ¼'],
    // Said 10 by the fiche, which rounds from ten on.
    [[['3', 3.4]], '11', '10'],
    [
      [
        ['1', 1.5],
        ['2', 1],
      ],
      '4',
      '3 ½',
    ],
  ] as const)('%j is %s, its exact amount %s', (shares, whole, kept) => {
    expect(toBuy(...shares)).toBe(whole);
    expect(exact(...shares)).toBe(kept);
  });

  test.each([
    [['7', 29 / 7], '29'],
    [['3', 2], '6'],
    [['une gousse', 1], 'une gousse'],
    [['1 c. à soupe', 1.5], '1 ½ c. à soupe'],
    [['1 verre', 1.5], '1 ½ verre'],
    [['1 tasse', 1.5], '1 ½ tasse'],
    [['1 poignée', 1.5], '1 ½ poignée'],
    [['2 pincées', 0.75], '1 ½ pincée'],
    [['2 traits', 0.75], '1 ½ trait'],
    [['20 cl', 1.5], '30 cl'],
  ] as const)('%j stays %s', (one, text) => {
    expect(toBuy(one)).toBe(text);
  });
});

describe('A pound or an ounce is weighed, never bought whole', () => {
  test.each([
    [[['1/2 lb', 1]], '1/2 lb'],
    [[['1 1/2 lb', 1]], '1 1/2 lb'],
    [[['1/2 lbs', 1]], '1/2 lbs'],
    [[['1 lb', 1.5]], '1 ½ lb'],
    [[['3 oz', 0.5]], '1 ½ oz'],
    [[['1 à 2 lb', 0.5]], '½ à 1 lb'],
    [
      [
        ['1/2 lb', 1],
        ['1/2 lb', 1],
      ],
      '1 lb',
    ],
    [
      [
        ['1/2 lb', 1],
        ['1 lb', 1],
      ],
      '1 ½ lb',
    ],
    [[['8 oz', 2]], '16 oz'],
    [
      [
        ['8 oz', 1],
        ['8 oz', 1],
      ],
      '16 oz',
    ],
  ] as const)('%j is %s', (shares, total) => {
    expect(toBuy(...shares)).toBe(total);
    expect(exact(...shares)).toBe(total);
  });
});

describe('More is needed when what is bought grows', () => {
  test.each([
    [['200 g', 1], ['200 g', 1.5], true],
    [['200 g', 1.5], ['200 g', 1], false],
    [['200 g', 1], ['200 g', 1], false],
    [['900 g', 1], ['1 kg', 1], true],
    [['2 gousses', 1], ['2 à 3 gousses', 1], true],
    // 3,75 then 3,9 eggs are four to buy.
    [['3', 1.25], ['3', 1.3], false],
    [['3', 1], ['3', 1.25], true],
    [['1/2 lb', 1], ['1/2 lb', 1.5], true],
    [['une pincée', 1], ['une pincée', 3], false],
    [['200 g', 1], ['3', 1], false],
  ] as const)('%j then %j: %s', (before, after, more) => {
    expect(needsMore(share(before), share(after))).toBe(more);
  });
});
