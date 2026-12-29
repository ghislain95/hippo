// What a step shows beside its American measures (metric-measures, design D3).
import { editsOfStep } from './stepMeasures';

/** The step as it is read, with plain spaces. */
function read(text: string, names: string[] = [], factor = 1): string {
  let shown = '';
  let at = 0;
  for (const edit of editsOfStep(text, names, factor)) {
    shown += text.slice(at, edit.start) + edit.text;
    at = edit.end;
  }
  return (shown + text.slice(at)).replace(/\u00a0/g, ' ');
}

const OVEN = 'Préchauffer le four à 350 °F, beurrer un moule de 9 pouces et fondre 4 oz de beurre.';

describe('A step shows its equivalents in parentheses', () => {
  test('A step in American measures is readable in metric', () => {
    expect(read(OVEN, ['beurre'])).toBe(
      'Préchauffer le four à 350 °F (≈ 175 °C), beurrer un moule de 9 pouces (≈ 23 cm) et fondre 4 oz (≈ 115 g) de beurre.',
    );
  });

  test('Temperatures and sizes ignore the portions', () => {
    expect(read(OVEN, ['beurre'], 2)).toBe(
      'Préchauffer le four à 350 °F (≈ 175 °C), beurrer un moule de 9 pouces (≈ 23 cm) et fondre 8 oz (≈ 225 g) de beurre.',
    );
  });

  test('Each form of temperature and size is converted', () => {
    const forms = [
      ['165 °F', '≈ 74 °C'],
      ['350°F', '≈ 175 °C'],
      ['350-375 °F', '≈ 175 à 190 °C'],
      ['350 à 375 °F', '≈ 175 à 190 °C'],
      ['325 degrés Fahrenheit', '≈ 165 °C'],
      ['à 0 °F', '≈ -18 °C'],
      ['entre -10 et 10 °F', '≈ -23 à -12 °C'],
      ['une température de 40 °F', '≈ 4 °C'],
      ['-10 °F', '≈ -23 °C'],
      ['entre 350 et 375 °F', '≈ 175 à 190 °C'],
      ['9 x 13 pouces', '≈ 23 x 33 cm'],
      ['9 × 13 × 2 pouces', '≈ 23 x 33 x 5 cm'],
      ['1/4 de pouce', '≈ 6 mm'],
      ['1 pouce', '≈ 2,5 cm'],
      ['1 1/2 pouce', '≈ 3,8 cm'],
      ['½ pouce', '≈ 1,3 cm'],
      ['8 à 10 pouces', '≈ 20 à 25 cm'],
      ['1-1/2 pouce', '≈ 3,8 cm'],
    ] as const;
    expect(forms.map(([form]) => read(`Voilà ${form} ici.`))).toEqual(
      forms.map(([form, metric]) => `Voilà ${form} (${metric}) ici.`),
    );
  });

  test('A measure given twice is not converted again', () => {
    const steps = [
      ...['Cuire à 350 °F (175 °C).', 'Cuire à 180 °C (350 °F).', 'Cuire à 180 °C / 350 °F.'],
      ...['Cuire à 180 °C (th. 6, 350 °F).', 'Fondre 4 oz (115 g) de beurre.'],
      ...['Fondre 4 oz de beurre (115 g).', 'Fondre 115 g de beurre (4 oz).'],
      ...['Prendre un moule de 9 pouces / 23 cm.', 'Un plat de 9 x 13 pouces (23 x 33 cm).'],
      ...['Verser 1 tasse (environ 240 ml) de lait.', 'Verser 240 ml, soit 1 tasse de lait.'],
      ...['Dorer 1 lb (16 oz, 450 g) de lait.', 'Verser 8 oz (1 tasse, 225 g) de lait.'],
      'Fondre 4 oz (1 bâton, 115 g) de beurre.',
      ...['Verser 1 tasse de lait, soit 240 ml.', 'Verser 1 tasse [240 ml] de lait.'],
    ];
    expect(steps.map((step) => read(step, ['beurre', 'lait']))).toEqual(steps);
  });

  test('A step reads the liquid beside its ounces', () => {
    const shown = (step: string, names: string[] = []) => read(step, names);
    expect(shown('Verser 8 oz de lait.')).toBe('Verser 8 oz (≈ 240 ml) de lait.');
    expect(shown('Verser 1 tasse (8 oz) de lait.')).toBe(
      'Verser 1 tasse (8 oz, ≈ 240 ml) de lait.',
    );
    expect(shown('Verser 8 oz (1 tasse) de lait.')).toBe(
      'Verser 8 oz (1 tasse, ≈ 240 ml) de lait.',
    );
    expect(shown('Verser le lait (8 oz).')).toBe('Verser le lait (8 oz, ≈ 240 ml).');
    expect(shown('Ajouter le bouillon de poulet (14 oz) et cuire.')).toBe(
      'Ajouter le bouillon de poulet (14 oz, ≈ 420 ml) et cuire.',
    );
    expect(shown('Mélanger le beurre et le lait (8 oz).')).toBe(
      'Mélanger le beurre et le lait (8 oz, ≈ 240 ml).',
    );
    expect(shown('Fondre le chocolat au lait (8 oz).')).toBe(
      'Fondre le chocolat au lait (8 oz, ≈ 225 g).',
    );
    // The list says it more fully than the step.
    expect(shown('Verser 14 oz de lait.', ['lait concentré sucré'])).toBe(
      'Verser 14 oz (≈ 395 g) de lait.',
    );
    expect(
      shown('Verser 14 oz de lait.', ['lait concentré sucré', 'lait concentré non sucré']),
    ).toBe('Verser 14 oz (≈ 395 g) de lait.');
    expect(shown('Verser 8 oz de lait.', ['lait', 'lait concentré sucré'])).toBe(
      'Verser 8 oz (≈ 240 ml) de lait.',
    );
  });

  test('What cannot be converted for certain is left as written', () => {
    const steps = [
      // A difference is no temperature.
      ...['Baisser le four de 25 °F.', 'Cuire à 25 °F de moins.', 'Augmenter la chaleur de 50 °F.'],
      ...['Baisser la température de 25 °F.', 'Réduire la température du four de 25 °F.'],
      'Diminuer la température de cuisson de 25 °F si le moule est foncé.',
      'Augmenter la température de 50 °F.',
      ...['Enlever 25 °F pour un moule foncé.', 'Garder une marge de 5 °F.', 'À +/-5 °F près.'],
      ...['Couper à 1 pouce et demi du bord.', 'Couper en 8 à 1 pouce du bord.'],
      // A sum in two units.
      ...['Ajouter 1 lb et 4 oz de beurre.', 'Ajouter 1 lb 4 oz de beurre.'],
      // What it holds, not what it weighs.
      ...['Répartir dans 4 ramequins de 6 oz.', 'Remplir un bocal de 16 oz.'],
      ...['Ouvrir une canette de 12 oz.', 'Ouvrir une canette de bière de 12 oz.'],
      ...['Beurrer des moules à muffins de 4 oz.', 'Ajouter 2 c. à soupe + 1 tasse de beurre.'],
    ];
    expect(steps.map((step) => read(step, ['beurre']))).toEqual(steps);
  });

  test('What may not be an amount is left as written', () => {
    const steps = [
      ...['Répartir dans 4 tasses.', 'Ajouter 1 tasse et demie de farine.'],
      ...['Ajouter 1 tasse + 2 c. à soupe de farine.', "Verser 1 tasse à café d'huile."],
      ...['Servir avec une tasse de thé.', 'Mélanger 200 g de farine et 3 œufs.'],
      ...['Presser avec le pouce.', 'Ajouter 1 livre de beurre.', 'Poser 2 c. à soupe de farine.'],
    ];
    expect(steps.map((step) => read(step, ['farine', 'huile', 'beurre']))).toEqual(steps);
  });

  test.each([
    ['Verser 1/4 de tasse de lait.', ['lait'], 'Verser 1/4 de tasse (≈ 60 ml) de lait.'],
    [
      'Baisser le feu et cuire jusqu’à une température interne de 165 °F.',
      [],
      'Baisser le feu et cuire jusqu’à une température interne de 165 °F (≈ 74 °C).',
    ],
    ['Cuire 5 minutes de plus, à 350 °F.', [], 'Cuire 5 minutes de plus, à 350 °F (≈ 175 °C).'],
    [
      'Beurrer un moule de 9 pouces 25 minutes avant.',
      [],
      'Beurrer un moule de 9 pouces (≈ 23 cm) 25 minutes avant.',
    ],
    ['Dorer 1 lb (16 oz) de bœuf.', ['bœuf'], 'Dorer 1 lb (16 oz, ≈ 455 g) de bœuf.'],
    ['Ajouter 1 tasse de sucre glace.', ['sucre'], 'Ajouter 1 tasse (≈ 240 ml) de sucre glace.'],
    [
      'Ajouter 1 tasse de sucre tout en fouettant.',
      ['sucre'],
      'Ajouter 1 tasse (≈ 200 g) de sucre tout en fouettant.',
    ],
    [
      'Ajouter le paquet de 8 oz de fromage frais.',
      [],
      'Ajouter le paquet de 8 oz (≈ 225 g) de fromage frais.',
    ],
    ["Verser l'eau tiède (95 °F).", [], "Verser l'eau tiède (95 °F, ≈ 35 °C)."],
    // The weight is the one of the ingredient of the recipe.
    ['Verser 2 tasses de farine.', ['farine'], 'Verser 2 tasses (≈ 240 g) de farine.'],
    ['Verser une tasse de lait.', ['lait'], 'Verser une tasse (≈ 240 ml) de lait.'],
    // Two of them, of different weights: millilitres are true for both.
    ['Verser 1 tasse de sucre.', ['sucre', 'sucre glace'], 'Verser 1 tasse (≈ 240 ml) de sucre.'],
    ['Ajouter 1 tasse de riz cuit.', ['riz'], 'Ajouter 1 tasse (≈ 240 ml) de riz cuit.'],
    [
      'Ajouter 1 tasse de riz basmati cuit.',
      ['riz basmati'],
      'Ajouter 1 tasse (≈ 240 ml) de riz basmati cuit.',
    ],
    [
      'Ajouter 1 tasse de noisettes en poudre.',
      ['noisettes'],
      'Ajouter 1 tasse (≈ 240 ml) de noisettes en poudre.',
    ],
    [
      'Ajouter 1 tasse de farine en remuant, puis le lait.',
      ['farine'],
      'Ajouter 1 tasse (≈ 120 g) de farine en remuant, puis le lait.',
    ],
    [
      'Ajouter 1 tasse de farine dans le bol.',
      ['farine complète'],
      'Ajouter 1 tasse (≈ 115 g) de farine dans le bol.',
    ],
    ['Verser 8 onces liquides de lait.', ['lait'], 'Verser 8 onces liquides (≈ 240 ml) de lait.'],
    [
      'Fondre 4 oz (1/2 tasse) de beurre.',
      ['beurre'],
      'Fondre 4 oz (1/2 tasse, ≈ 115 g) de beurre.',
    ],
    // Another ingredient, in grams, further on.
    [
      'Fondre 4 oz de beurre demi-sel puis ajouter 5 g de sel.',
      ['beurre'],
      'Fondre 4 oz (≈ 115 g) de beurre demi-sel puis ajouter 5 g de sel.',
    ],
    // Not in the list of ingredients.
    ["Verser 2 tasses d'eau.", ['farine'], "Verser 2 tasses (≈ 480 ml) d'eau."],
    // The size of a piece is converted, and does not follow the portions.
    ['Former des boulettes de 2 oz.', ['bœuf'], 'Former des boulettes de 2 oz (≈ 57 g).'],
    ['Fondre 4 oz. de beurre.', ['beurre'], 'Fondre 4 oz. (≈ 115 g) de beurre.'],
    ['Peser 4 oz.', ['beurre'], 'Peser 4 oz (≈ 115 g).'],
    ['Verser 8 fl oz de lait.', ['lait'], 'Verser 8 fl oz (≈ 240 ml) de lait.'],
    // Already between parentheses.
    ['Fondre le beurre (4 oz).', ['beurre'], 'Fondre le beurre (4 oz, ≈ 115 g).'],
    ['Cuire (à 350 °F) puis 4 oz.', [], 'Cuire (à 350 °F, ≈ 175 °C) puis 4 oz (≈ 115 g).'],
  ])('« %s » with %j', (step, names, expected) => {
    expect(read(step, names)).toBe(expected);
  });

  test('an amount that follows the portions gives its exact equivalent', () => {
    expect(read('Verser 1 tasse de lait.', ['lait'], 9 / 8)).toBe(
      'Verser 1 tasse (≈ 270 ml) de lait.',
    );
  });

  test('an amount that does not follow them is converted as it is written', () => {
    expect(read('Compter 4 oz de beurre par personne.', ['beurre'], 2)).toBe(
      'Compter 4 oz (≈ 115 g) de beurre par personne.',
    );
  });
});
