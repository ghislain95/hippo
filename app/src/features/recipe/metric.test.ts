// The metric equivalent of American measures (metric-measures, design D1).
import { metricText } from './quantity';

const plain = (text: string | null) => text?.replace(/\u00a0/g, ' ') ?? null;
const metric = (text: string, name = 'lait', factor = 1) =>
  plain(metricText({ text, name, factor }));

describe('An ingredient shows its metric equivalent', () => {
  test.each([
    ['2 tasses', 'farine', '≈ 240 g'],
    ['4 oz', 'beurre doux', '≈ 115 g'],
    ['1 lb', 'bœuf haché', '≈ 455 g'],
    ['2 lbs', 'porc', '≈ 905 g'],
    ['1/4 oz', 'levure', '≈ 7 g'],
    ['8 fl oz', 'lait', '≈ 240 ml'],
    ['8 fl. oz', 'lait', '≈ 240 ml'],
    ['8 oz liquides', 'lait', '≈ 240 ml'],
    ['8 onces liquides', 'lait', '≈ 240 ml'],
    ['1 tasse bien tassée', 'cassonade', '≈ 215 g'],
    ['2/3 tasse', 'lait', '≈ 160 ml'],
    ['1/4 de tasse', 'sucre', '≈ 50 g'],
    ["1/2 d'once", 'levure', '≈ 14 g'],
    ['environ 2 tasses', 'farine', '≈ 240 g'],
    ['une tasse', 'sucre', '≈ 200 g'],
  ])('« %s » of %s is %s', (text, name, expected) => {
    expect(metric(text, name)).toBe(expected);
  });

  test('What is not an American measure shows nothing more', () => {
    const texts = [
      ...['200 g', '20 cl', '2 c. à soupe', '1 c. à café', '1 livre', '3', '1 tasse à café'],
      ...['1 boîte de 14 oz', 'au goût', '', '1 tasse (240 ml)', '2 tasses de 250 ml'],
      ...['4 oz / 115 g', '1 lb 4 oz', '1 tasse et demie', '1 grande tasse', '2 verres'],
      // Two to three, or two thirds.
      '2/3 tasses',
    ];
    expect(texts.map((text) => metric(text))).toEqual(texts.map(() => null));
  });
});

describe('A cup weighs what its ingredient weighs', () => {
  test('A cup is in grams or in millilitres', () => {
    const inGrams = [
      ...['farine', 'farine de blé T55', 'sucre', 'sucre glace', 'cassonade', 'beurre mou'],
      ...['cacao en poudre', 'riz'],
    ];
    const others = [
      ...['lait', 'myrtilles', 'farine de lupin', 'riz cuit', "beurre d'escargot"],
      ...['amandes moulues', 'oignons verts'],
    ];

    expect(inGrams.map((name) => metric('1 tasse', name))).toEqual(
      [120, 120, 200, 115, 215, 225, 84, 200].map((grams) => `≈ ${grams} g`),
    );
    expect(others.map((name) => metric('1 tasse', name))).toEqual(others.map(() => '≈ 240 ml'));
  });

  test.each([
    ['Farine tout usage', '≈ 120 g'],
    ['farine d’amande', '≈ 96 g'],
    ["poudre d'amandes", '≈ 96 g'],
    ['amandes en poudre', '≈ 96 g'],
    ['amandes effilées', '≈ 240 ml'],
    // Powdered sugar in Québec, caster sugar in France.
    ['sucre en poudre', '≈ 240 ml'],
    ['sucre ou miel', '≈ 240 ml'],
    ['oignon jaune haché', '≈ 140 g'],
    ['beurre doux, coupé en petits dés', '≈ 225 g'],
    ['beurre fondu et refroidi', '≈ 225 g'],
    ["flocons d'avoine à l'ancienne", '≈ 90 g'],
    ['riz blanc à grains longs', '≈ 200 g'],
    ['farine tout usage non blanchie', '≈ 120 g'],
    ['sucre cristallisé, divisé', '≈ 200 g'],
    ['fromage à la crème à température ambiante', '≈ 225 g'],
    ['sucre en morceaux', '≈ 240 ml'],
    ['parmesan en cubes', '≈ 240 ml'],
    ['oignons verts', '≈ 240 ml'],
    ['amandes moulues', '≈ 240 ml'],
    ['noisettes moulues', '≈ 240 ml'],
    ['chapelure fraîche', '≈ 240 ml'],
    ['riz basmati', '≈ 200 g'],
    ['riz précuit', '≈ 240 ml'],
    ['riz blanc non cuit', '≈ 200 g'],
    ['chocolat noir haché', '≈ 170 g'],
    ['chocolat râpé', '≈ 240 ml'],
    ['cheddar fort râpé', '≈ 115 g'],
    ['farine, plus un peu pour le plan de travail', '≈ 120 g'],
    ['sucre à confiture', '≈ 240 ml'],
    ['beurre à température ambiante', '≈ 225 g'],
    ['beurre fondu', '≈ 225 g'],
    ['beurre de cacahuètes', '≈ 270 g'],
    ['chocolat fondu', '≈ 240 ml'],
    ['chocolat au lait', '≈ 170 g'],
    ['grosses pépites de chocolat', '≈ 170 g'],
    ['noix hachées', '≈ 115 g'],
    ['noix de coco râpée', '≈ 240 ml'],
    ['riz soufflé', '≈ 240 ml'],
    ['chapelure panko', '≈ 50 g'],
    ['lait en poudre', '≈ 240 ml'],
    ['', '≈ 240 ml'],
  ])('a cup of « %s » is %s', (name, expected) => {
    expect(metric('1 tasse', name)).toBe(expected);
  });
});

describe('The equivalent is computed on the exact amount', () => {
  test('The equivalent follows the portions', () => {
    expect(metric('1 tasse', 'lait', 9 / 8)).toBe('≈ 270 ml');
  });

  test('A range and a large amount are converted', () => {
    expect(metric('1 à 2 tasses', 'farine')).toBe('≈ 120 à 240 g');
    expect(metric('3 lb', 'porc')).toBe('≈ 1,35 kg');
    expect(metric('8 tasses', 'bouillon')).toBe('≈ 1,9 l');
  });
});

describe('An ounce of a liquid is a fluid ounce', () => {
  test('An ounce of a liquid is in millilitres', () => {
    expect(metric('8 oz', 'lait entier')).toBe('≈ 240 ml');
    expect(metric('2 oz', 'gin')).toBe('≈ 60 ml');
    expect(metric('14 oz', 'bouillon de poulet faible en sodium')).toBe('≈ 420 ml');
  });

  test('What is sold by weight stays in grams', () => {
    expect(metric('14 oz', 'lait concentré sucré')).toBe('≈ 395 g');
    expect(metric('8 oz', 'crème fraîche')).toBe('≈ 225 g');
    expect(metric('8 oz', 'chocolat au lait')).toBe('≈ 225 g');
  });

  test.each([
    ...['liqueur de café', 'sirop simple', 'jus de citron vert', 'vin blanc sec', "huile d'olive"],
    ...['eau tiède', 'crème liquide entière', 'café noir', 'lait de coco', 'triple sec'],
    ...['eau de cuisson', 'vinaigre de cidre', 'sauce soja'],
  ])('« 1 oz » of %s is 30 ml', (name) => {
    expect(metric('1 oz', name)).toBe('≈ 30 ml');
  });

  test.each([
    ...['café', 'café moulu', 'bouillon en poudre', 'lait en poudre', 'huile de coco solide'],
    ...['crème', 'vin blanc ou bouillon', 'bœuf haché'],
  ])('« 1 oz » of %s is 28 g', (name) => {
    expect(metric('1 oz', name)).toBe('≈ 28 g');
  });

  test('A pound of a liquid is still a weight', () => {
    expect(metric('1 lb', 'lait')).toBe('≈ 455 g');
  });
});
