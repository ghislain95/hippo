import { readQuantity, scaleQuantity } from './quantity';

/** A text with its no-break spaces as plain ones, to be read in a table. */
const plain = (text: string) => text.replace(/ /g, ' ');
const scaled = (text: string, factor: number) => {
  const result = scaleQuantity(text, factor);
  return { ...result, text: plain(result.text) };
};

/** Every form of design D1 that is read, with what one and a half times it is. */
const READ: [string, string][] = [
  // The numbers
  ['200 g', '300 g'],
  ['200g', '300 g'],
  ['1,2 kg', '1,8 kg'],
  ['1.5 kg', '2,25 kg'],
  ['1 200 g', '1,8 kg'],
  ['1/2 c. à café', '¾ c. à café'],
  ['1 1/2 c. à soupe', '2 ¼ c. à soupe'],
  ['½ botte', '¾ botte'],
  ['1 ½ verre', '2 ¼ verres'],
  ['1½ verre', '2 ¼ verres'],
  ['⅔ tasse', '1 tasse'],
  ['une botte', '1 ½ botte'],
  ['Deux gousses', '3 gousses'],
  ['trois', '4 ½'],
  ['quatre', '6'],
  ['cinq', '7 ½'],
  ['six', '9'],
  ['sept', '11'],
  ['huit', '12'],
  ['neuf', '14'],
  ['dix', '15'],
  ['douze', '18'],
  ['3', '4 ½'],
  // The ranges
  ['2 à 3 gousses', '3 à 4 ½ gousses'],
  ['2 ou 3', '3 ou 4 ½'],
  ['2-3 gousses', '3-4 ½ gousses'],
  ['250 – 300 g', '375 – 450 g'],
  ['un ou deux', '1 ½ ou 3'],
  ['1/2 à 1 c. à café', '¾ à 1 ½ c. à café'],
  ['800 à 900 g', '1,2 à 1,35 kg'],
  ['500 à 800 g', '750 g à 1,2 kg'],
  // About
  ['environ 200 g', 'environ 300 g'],
  ['env. 200 g', 'env. 300 g'],
  ['~200 g', '~300 g'],
  ['~ 200 g', '~ 300 g'],
  ['200 g environ', '300 g environ'],
  // The units
  ['25 cl', '38 cl'],
  ['0,5 l', '75 cl'],
  ['1 L', '1,5 l'],
  ['2 dl', '30 cl'],
  ['200 ml', '300 ml'],
  ['2 litres', '3 l'],
  ['200 grammes', '300 g'],
  ['100 gr.', '150 g'],
  ['1,250 kg', '1,9 kg'],
  ['1.200 kg', '1,8 kg'],
  ['1,200 l', '1,8 l'],
  ['0,125 l', '19 cl'],
  ['2 cuillères à soupe', '3 cuillères à soupe'],
  ['2 càs', '3 càs'],
  ['4 belles tranches', '6 belles tranches'],
  ['2 (petits)', '3 (petits)'],
  ['2, battus', '3, battus'],
  ['200 g de noix', '300 g de noix'],
  // Each thing has that weight
  ['2 boîtes de 400 g', '3 boîtes de 400 g'],
  ['1 boîte de 400 g', '1 ½ boîte de 400 g'],
  ['2 pavés de saumon de 120 à 150 g', '3 pavés de saumon de 120 à 150 g'],
  ['2 boîtes de 400g égouttées', '3 boîtes de 400g égouttées'],
  // A vague measure, counted from two on
  ['2 filets', '3 filets'],
  ['2 pincées', '3 pincées'],
  ['1 à 2 pincées', '1 ½ à 3 pincées'],
  ['10 noix', '15 noix'],
  // A fraction that cannot be a range: before a singular unit or a spoon, or under one half
  ['2/3 tasse', '1 tasse'],
  ['3/4 c. à café', '1 c. à café'],
  ['1/4 de botte', '⅓ de botte'],
  ['1 2/3 tasse', '2 ½ tasses'],
  ['3/4 de litre', '1,15 l'],
  ['1/4 de litre', '38 cl'],
];

/** Every form of design D1 that is refused. */
const KEPT: [string, string][] = [
  ['no text', ''],
  ['a blank text', '  '],
  ['no number', 'au goût'],
  ['no number first', 'le jus de 2 citrons'],
  ['a number written another way', 'vingt'],
  ['a number written another way', 'dix-huit'],
  ['a number written another way', 'deux cents grammes'],
  ['thousands or decimals', '1.200 g'],
  ['thousands or decimals', '1,200 g'],
  ['thousands or decimals', '1,250'],
  ['two separators', '1.200,5 kg'],
  ['a vague measure', 'une pincée'],
  ['a vague measure', '1 pincée'],
  ['a vague measure', 'une pincée'.normalize('NFD')],
  ['a vague measure', 'une belle pincée de sel'],
  ['a vague measure', 'un filet'],
  ['a vague measure', 'un petit filet'],
  ['a vague measure', '1 noix'],
  ['a vague measure', 'un peu'],
  ['a vague measure', 'un trait'],
  ['a vague measure', 'une goutte'],
  ['a vague measure', '½ pincée'],
  ['a size', '3 cm'],
  ['a size', '5 mm'],
  ['a size', '2 à 3 cm'],
  ['a size', '3 centimètres'],
  ['a number in disguise', 'une dizaine'],
  ['a number in disguise', 'un demi'],
  ['a number in disguise', 'une demi-gousse'],
  ['a number in disguise', '1 quart'],
  ['a number in disguise', '2 douzaines'],
  ['a number in disguise', '1 tiers'],
  ['a number in disguise', '1 verre et demi'],
  ['a number in disguise', '1 kg et demi'],
  ['a range or a fraction', '2/3 gousses'],
  ['a range or a fraction', '3/4 pommes'],
  ['a range or a fraction', '6/8 crevettes'],
  ['a range or a fraction', '2/3 petites tomates'],
  ['a range or a fraction', '2/3 cuillères à soupe'],
  ['a range or a fraction', '2/3'],
  ['an amount for each', '10 g au litre'],
  ['an amount for each', '20 g au kilo de farine'],
  ['a multiple of something else', '2 fois le volume de riz'],
  ['an amount for each', '100 g par personne'],
  ['an amount for each', '1 pour chaque bol'],
  ['another number', '1 boîte (400 g)'],
  ['another number', '25 cl (1 verre)'],
  ['another number', '200 g + 50 g'],
  ['another number', '200 g à 300 g'],
  ['another number', '1 kg 200'],
  ['another number', '1 l 1/2'],
  ['another number', '2 x 400 g'],
  ['another number', '2 ou 3 ou 4'],
  ['another number', '1 ⅜ tasse'],
  ['another number', '2 gousses ou une tête'],
  ['another number', '1 morceau de 3 cm'],
  ['another number', '1 boîte 4/4'],
  ['another number', '2 boîtes de 12'],
  ['another number', '2 boîtes de 400 g et 3 pots'],
  ['a range the wrong way round', '3 à 2'],
  ['a range the wrong way round', '1-1/2 tasse'],
  ['not a fraction', '3/0'],
  ['not a fraction', '6/4'],
  ['nothing', '0 g'],
  ['not an amount', '10 %'],
  ['not an amount', '200 °C'],
  ['not an amount', '200 g/personne'],
];

describe('A quantity is recalculated only when it is read with certainty', () => {
  test('Each form of quantity is recalculated or kept', () => {
    const texts = [
      '1,2 kg',
      '25 cl',
      '1/2 c. à café',
      '2 à 3 gousses',
      '3',
      '2 boîtes de 400 g',
      'une pincée',
      '1 boîte (400 g)',
      '200 g + 50 g',
      '1 morceau de 3 cm',
      'au goût',
    ];

    expect(texts.map((text) => plain(scaleQuantity(text, 1.5).text))).toEqual([
      '1,8 kg',
      '38 cl',
      '¾ c. à café',
      '3 à 4 ½ gousses',
      '4 ½',
      '3 boîtes de 400 g',
      ...texts.slice(6),
    ]);
    expect(texts.map((text) => scaleQuantity(text, 1.5).scaled)).toEqual([
      ...Array(6).fill(true),
      ...Array(5).fill(false),
    ]);
  });

  test('A fraction that may be a range is kept', () => {
    const texts = ['2/3 gousses', '3/4 pommes', '2/3 tasse', '3/4 c. à café', '3/4 de litre'];

    expect(texts.map((text) => scaled(text, 2).text)).toEqual([
      '2/3 gousses',
      '3/4 pommes',
      '1 ⅓ tasse',
      '1 ½ c. à café',
      '1,5 l',
    ]);
  });

  test.each(READ)('« %s » made one and a half times is « %s »', (text, expected) => {
    expect(scaled(text, 1.5)).toEqual({ text: expected, scaled: true });
  });

  test.each(KEPT)('%s: « %s » keeps its text', (_why, text) => {
    expect(readQuantity(text)).toBeNull();
    expect(scaleQuantity(text, 1.5)).toEqual({ text, scaled: false });
  });

  test.each([...READ.map(([text]) => text), ...KEPT.map(([, text]) => text), ' 200 g '])(
    '« %s » is as written at the portions of the recipe',
    (text) => {
      expect(scaleQuantity(text, 1)).toEqual({ text, scaled: false });
    },
  );

  test('its parts are read', () => {
    expect(readQuantity('environ 1 à 1 1/2 kg de bœuf')).toEqual({
      prefix: 'environ ',
      low: 1,
      high: 1.5,
      separator: ' à ',
      unit: 'kg',
      rest: ' de bœuf',
    });
  });

  test.each([
    ['no-break spaces', '1 200 g'],
    ['narrow no-break spaces', '1 200 g'],
    ['thin spaces', '1 200 g'],
    ['spaces around', '  1 200 g '],
  ])('%s are spaces', (_name, text) => {
    expect(scaled(text, 2)).toEqual({ text: '2,4 kg', scaled: true });
  });

  test('a number is never parted from its unit nor from its fraction', () => {
    expect(scaleQuantity('200 g', 2).text).toBe('400 g');
    expect(scaleQuantity('3 gousses', 1.5).text).toBe('4 ½ gousses');
    expect(scaleQuantity('1', 2).text).toBe('2 ×');
  });

  test('a long text is read at once', () => {
    const started = performance.now();
    for (const text of [
      `200 g ${'de farine bien tamisée '.repeat(5_000)}`,
      `200 g ${'1 '.repeat(50_000)}`,
      '1'.repeat(100_000),
      `1${' '.repeat(100_000)}g`,
      `1${' 000'.repeat(50_000)}`,
      `2 boîtes ${'de 400 '.repeat(20_000)}`,
    ]) {
      scaleQuantity(text, 2);
    }
    expect(performance.now() - started).toBeLessThan(2_000);
    expect(scaled(`2 sachets ${'bien remplis '.repeat(20)}`.trim(), 2).text).toMatch(/^4 sachets/);
  });
});

describe('A recalculated amount is rounded to what can be measured', () => {
  test('Amounts are rounded by their size', () => {
    expect(scaled('350 g', 5 / 6).text).toBe('290 g');
    expect(scaled('750 g', 12 / 6).text).toBe('1,5 kg');
    expect(scaled('3', 6 / 4).text).toBe('4 ½');
    expect(scaled('1 c. à soupe', 6 / 4).text).toBe('1 ½ c. à soupe');
  });

  test.each([
    // g and ml
    ['100 g', 1.234, '125 g'],
    ['99 g', 1.005, '99 g'],
    ['10 g', 1.26, '13 g'],
    ['5 g', 1.45, '7,5 g'],
    ['5 ml', 1.5, '7,5 ml'],
    ['1 g', 1.26, '1,3 g'],
    ['999 g', 1.0001, '1 kg'],
    ['1 kg', 0.5, '500 g'],
    ['1 kg', 1.234, '1,25 kg'],
    ['10 kg', 1.5, '15 kg'],
    // cl below one litre, when written in cl, dl or l
    ['1 l', 1 / 3, '33 cl'],
    ['5 cl', 1.5, '7,5 cl'],
    ['50 cl', 2, '1 l'],
    ['75 cl', 2, '1,5 l'],
    ['500 ml', 2, '1 l'],
    // Spoons and counted things
    ['1', 1 / 4, '¼'],
    ['1', 1 / 3, '⅓'],
    ['2', 1 / 3, '⅔'],
    ['3', 1 / 4, '¾'],
    ['1/2 c. à café', 0.25, '⅛ c. à café'],
    ['1 c. à café', 0.2, '¼ c. à café'],
    ['9', 1.1, '10'],
    ['10', 1.06, '11'],
    ['7', 1.5, '11'],
    ['2 à 2 ½', 4, '8 à 10'],
    // Both ends of a range may round to the same
    ['100 à 101 g', 2, '200 g'],
  ])('« %s » times %d is « %s »', (text, factor, expected) => {
    expect(scaled(text, factor).text).toBe(expected);
  });

  test('a very large factor stays readable', () => {
    expect(scaled('200 g', 10_000).text).toBe('2000 kg');
    expect(scaled('3 œufs', 10_000).text).toBe('30000 œufs');
  });

  test.each([['1 g'], ['1 c. à café'], ['1'], ['1 à 2 g'], ['1 ml']])(
    '« %s » that would round to nothing keeps its text',
    (text) => {
      expect(scaleQuantity(text, 0.001)).toEqual({ text, scaled: false });
    },
  );

  test.each([
    ['1 gousse', 2, '2 gousses'],
    ['2 gousses', 0.5, '1 gousse'],
    ['1 gousse', 1.5, '1 ½ gousse'],
    ['1 grosse gousse', 2, '2 grosses gousses'],
    ['2 petits bouquets', 0.5, '1 petit bouquet'],
    ['1 morceau', 3, '3 morceaux'],
    ['2 morceaux', 0.5, '1 morceau'],
    ['1 bocal', 2, '2 bocaux'],
    ['2 bocaux', 0.5, '1 bocal'],
    ['2 noix', 0.5, '1 noix'],
    ['2 gros', 0.5, '1 gros'],
    ['1 cuillère à soupe', 2, '2 cuillères à soupe'],
    ['1 c. à soupe', 2, '2 c. à soupe'],
    ['1 cc', 2, '2 cc'],
    ['1 pour la pâte', 2, '2 pour la pâte'],
    ['1 brin de thym', 2, '2 brins de thym'],
    ['1 petite de 400 g', 2, '2 petites de 400 g'],
    ['1 gousse entière', 2, '2 gousses entières'],
    ['2 steaks hachés de 100 g', 0.5, '1 steak haché de 100 g'],
    ['1 tranche bien épaisse', 2, '2 tranches bien épaisse'],
    ['1 pot environ', 2, '2 pots environ'],
    ['1 (petit)', 2, '2 (petit)'],
    ['1 chou', 2, '2 choux'],
    ['1 botte persil', 2, '2 bottes persil'],
    ['1 sachet levure chimique', 2, '2 sachets levure chimique'],
    ['2 maïs', 0.5, '1 maïs'],
    ['3/4 de litre', 2, '1,5 l'],
  ])('the unit agrees: « %s » times %d is « %s »', (text, factor, expected) => {
    expect(scaled(text, factor).text).toBe(expected);
  });

  test.each([
    ['1', 2, '2 ×'],
    ['2', 0.5, '1 ×'],
    ['1 gros œuf moyen', 2, '2 gros œufs moyens'],
    ['4 portions généreuses', 0.25, '1 portion généreuse'],
    ['3', 0.5, '1 ½ ×'],
    ['environ 1', 3, 'environ 3 ×'],
    ['1', 1.5, '1 ½'],
    ['2', 2, '4'],
    ['1 à 2', 2, '2 à 4'],
  ])('a bare number before a name: « %s » times %d is « %s »', (text, factor, expected) => {
    expect(scaled(text, factor).text).toBe(expected);
  });
});

test('A part of a unit that becomes whole loses its « de »', () => {
  const shown = (text: string, factor: number) =>
    scaleQuantity(text, factor).text.replace(/\u00a0/g, ' ');
  expect(shown('1/4 de tasse', 4)).toBe('1 tasse');
  expect(shown('1/4 de tasse', 8)).toBe('2 tasses');
  expect(shown("1/2 d'once", 4)).toBe('2 onces');
  expect(shown('1/4 de tasse', 2)).toBe('½ de tasse');
  expect(shown('1/2 de la pâte', 4)).toBe('2 de la pâte');
});
