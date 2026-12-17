// What the list shows of its lines (shopping-list-screen, design D4).
import { aShoppingLine, type ShoppingLine } from '@/features/offline/__fixtures__/builders';

import { onionsOfTwo, plain, recipeLines } from './__fixtures__/lines';
import { shoppingRows } from './rows';

const shown = (lines: ShoppingLine[]) =>
  shoppingRows(lines).map(({ name, amount, detail }) => [name, amount, detail].map(plain));
/** The details alone, as drawn and as VoiceOver reads them. */
const details = (lines: ShoppingLine[]) =>
  shoppingRows(lines).map(({ detail, detailLabel }) => [detail, detailLabel].map(plain));
const names = (...typed: string[]) =>
  shoppingRows(typed.map((name) => aShoppingLine(name))).map(({ name }) => name);

describe('Lines of the same ingredient are added up', () => {
  test('Two recipes with onion make one row', () => {
    expect(shown(onionsOfTwo())).toEqual([['Oignon', '4', 'Curry 1 ½ · Tarte 2']]);
  });

  test('What cannot be added stays apart', () => {
    const lines = recipeLines('Curry', { written: 4 }, [
      ['200 g', 'farine'],
      ['2 c. à soupe', 'farine'],
      ['20 cl', 'crème'],
      ['10 cl', 'crème liquide'],
      ['100 g', 'pâté'],
      ['200 g', 'pâtes'],
    ]);

    expect(shown(lines)).toEqual([
      ['Farine', '200 g', 'Curry'],
      ['Farine', '2 c. à soupe', 'Curry'],
      ['Crème', '20 cl', 'Curry'],
      ['Crème liquide', '10 cl', 'Curry'],
      ['Pâté', '100 g', 'Curry'],
      ['Pâtes', '200 g', 'Curry'],
    ]);
  });

  test('A line without quantity joins its ingredient', () => {
    const garlic = recipeLines('Curry', { written: 4 }, [['2 gousses', 'ail']]);
    const typed = aShoppingLine('ail');

    const row = ['Ail', '2 gousses', 'Curry 2 gousses · Ajouté à la main'];
    expect(shown([...garlic, typed])).toEqual([row]);
    expect(shown([typed, ...garlic])).toEqual([
      ['Ail', '2 gousses', 'Ajouté à la main · Curry 2 gousses'],
    ]);
  });

  test('the same ingredient twice in a recipe is told once, with its sum', () => {
    const lines = [
      ...recipeLines('Tarte', { written: 4 }, [
        ['100 g', 'beurre'],
        ['50 g', 'beurre'],
      ]),
      ...recipeLines('Curry', { written: 4, portions: 2 }, [['20 g', 'beurre']]),
    ];

    expect(shown(lines)).toEqual([['Beurre', '160 g', 'Tarte 150 g · Curry 10 g']]);
  });

  test('a quantity that is not read joins the same text only', () => {
    const lines = recipeLines('Curry', { written: 4 }, [
      ['une pincée', 'sel'],
      ['Une pincée', 'sel'],
      ['un filet', 'sel'],
    ]);

    expect(shown(lines).map(([, amount]) => amount)).toEqual(['2 × une pincée', 'un filet']);
  });

  test('A quantity that is not read is not told as recalculated', () => {
    const eggs = (title: string, portions: number) =>
      recipeLines(title, { written: 4, portions }, [['une douzaine', 'œufs']]);

    expect(shown(eggs('Curry', 8))).toEqual([
      ['Œufs', 'une douzaine', "Curry, quantité d'origine"],
    ]);
    expect(shown([...eggs('Curry', 8), ...eggs('Tarte', 4)])).toEqual([
      ['Œufs', '2 × une douzaine', "Curry, quantité d'origine · Tarte une douzaine"],
    ]);
  });

  test.each([
    ['Œufs', 'oeuf'],
    ['choux-fleurs', 'chou-fleur'],
    ["huile d'olive", 'Huile  d’olive'],
    ['pommes de terre', 'pomme de terre'],
    ['pâtés', 'pâté'],
  ])('« %s » and « %s » are one name', (one, other) => {
    expect(names(one, other)).toHaveLength(1);
  });

  test.each([
    ['pâte', 'pâté'],
    ['pâte', 'pâtes'],
    ['crème', 'crème liquide'],
  ])('« %s » and « %s » are two', (one, other) => {
    expect(names(one, other)).toHaveLength(2);
  });
});

describe('What is bought whole is rounded up', () => {
  test('Four and a half eggs are five to buy', () => {
    const tart = recipeLines('Tarte', { written: 4, portions: 6 }, [
      ['3', 'œufs'],
      ['1 gousse', 'ail'],
      ['20 cl', 'crème'],
      ['1 c. à soupe', 'moutarde'],
    ]);

    expect(shown(tart)).toEqual([
      ['Œufs', '5', 'Tarte 4 ½'],
      ['Ail', '2 gousses', 'Tarte 1 ½ gousse'],
      ['Crème', '30 cl', 'Tarte'],
      ['Moutarde', '1 ½ c. à soupe', 'Tarte'],
    ]);
  });

  test('A whole amount is not rounded further', () => {
    const lemons = recipeLines('Citronnade', { written: 7, portions: 29 }, [['7', 'citrons']]);

    expect(shown(lemons)).toEqual([['Citrons', '29', 'Citronnade']]);
  });
});

describe('A row stands for its lines', () => {
  test('What is in the basket is not bought twice', () => {
    const lines = [
      ...recipeLines('Curry', { written: 4 }, [['2', 'oignons']]).map((line) => ({
        ...line,
        ticked: true,
      })),
      ...recipeLines('Tarte', { written: 4 }, [['1', 'oignon']]),
    ];

    const rows = shoppingRows(lines);

    expect(rows.map(({ ticked, amount, detail }) => [ticked, amount, detail])).toEqual([
      [false, '1', 'Tarte'],
      [true, '2', 'Curry'],
    ]);
    expect(new Set(rows.map(({ key }) => key)).size).toBe(2);
  });

  test('a long title is cut after a word in the detail, and read whole', () => {
    const lines = [
      ...recipeLines('Curry de pois chiches aux épinards', { written: 4 }, [['1', 'oignon']]),
      ...recipeLines('Tarte fine aux oignons, express', { written: 4 }, [['2', 'oignons']]),
      ...recipeLines('Anticonstitutionnellement-vôtre', { written: 4 }, [['1', 'oignon']]),
      ...recipeLines('Vingt-quatre signes pile', { written: 4 }, [['1', 'oignon']]),
    ];

    expect(details(lines)).toEqual([
      [
        'Curry de pois chiches… 1 · Tarte fine aux oignons… 2 · Anticonstitutionnellemen… 1 · Vingt-quatre signes pile 1',
        'Curry de pois chiches aux épinards 1 · Tarte fine aux oignons, express 2 · Anticonstitutionnellement-vôtre 1 · Vingt-quatre signes pile 1',
      ],
    ]);
    expect(shoppingRows(lines)[0]?.recipes[0]?.title).toBe('Curry de pois chiches aux épinards');
  });

  test('it tells its recipes, each once', () => {
    const lines = [...onionsOfTwo(), aShoppingLine('oignon')];

    expect(shoppingRows(lines)[0]?.recipes).toEqual([
      { id: lines[0]?.item_id, title: 'Curry' },
      { id: lines[1]?.item_id, title: 'Tarte' },
    ]);
  });
});
