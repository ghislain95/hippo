import { stepEdits } from './stepQuantities';

/** The step as it is read once its edits are made, with plain spaces. */
function edited(text: string, names: string[], factor: number): string {
  let shown = '';
  let at = 0;
  for (const edit of stepEdits(text, names, factor)) {
    shown += text.slice(at, edit.start) + edit.text;
    at = edit.end;
  }
  return (shown + text.slice(at)).replace(/ /g, ' ');
}

const NAMES = [
  'bœuf haché',
  'farine',
  'oignon',
  'ail',
  'lait de coco',
  'œufs',
  'huile d’olive',
  'petits pois',
  'pommes de terre',
  'sel',
  'beurre',
  'filets de poulet',
  'feuilles de brick',
  'boules de mozzarella',
  'tranches de jambon',
  'riz',
  'viande hachée',
  'rôti de porc',
  'carottes',
  'noix',
];

describe('The quantities cited in the steps follow the portions', () => {
  test('A step follows the portions', () => {
    expect(
      edited('Verser 40 cl de lait de coco. Laisser mijoter 15 minutes à 180 °C.', NAMES, 1.5),
    ).toBe('Verser 60 cl de lait de coco. Laisser mijoter 15 minutes à 180 °C.');
  });

  test.each([
    'Former des boulettes de 30 g de bœuf.',
    'Compter 20 g de farine par personne.',
    "Couper en 2 l'oignon.",
    "Frotter le plat avec une gousse d'ail.",
    'Beurrer un plat de 24 cm.',
  ])('What is not an amount of an ingredient stays as written: « %s »', (step) => {
    expect(stepEdits(step, NAMES, 2)).toEqual([]);
  });

  test.each([
    ['Ajouter 200 g de farine.', 'Ajouter 400 g de farine.'],
    ['Ajouter 200 g farine.', 'Ajouter 400 g farine.'],
    ['Ajouter 200 g de farine.', 'Ajouter 400 g de farine.'],
    ['200 g de farine', '400 g de farine'],
    ["Verser 2 c. à soupe d'huile.", "Verser 4 c. à soupe d'huile."],
    ['Verser 2 c.à.s. d’huile.', 'Verser 4 c.à.s. d’huile.'],
    ['Verser 2 cuillères à soupe d’huile.', 'Verser 4 cuillères à soupe d’huile.'],
    ['Verser 1 cuillère d’huile.', 'Verser 2 cuillères d’huile.'],
    ['Hacher 1 gousse d’ail.', 'Hacher 2 gousses d’ail.'],
    ['Casser les 3 œufs.', 'Casser les 6 œufs.'],
    ['Casser 3 oeufs.', 'Casser 6 oeufs.'],
    ['Casser trois Œufs.', 'Casser 6 Œufs.'],
    ['Émincer 2 oignons.', 'Émincer 4 oignons.'],
    ['Émincer 1 oignon.', 'Émincer 2 × oignon.'],
    ['Émincer 1/2 oignon.', 'Émincer 1 oignon.'],
    ['Casser 2 à 3 œufs.', 'Casser 4 à 6 œufs.'],
    ['Verser 10-15 cl de lait.', 'Verser 20-30 cl de lait.'],
    ['Ajouter 200 g de petits pois.', 'Ajouter 400 g de petits pois.'],
    ['Ajouter 2 pincées de sel.', 'Ajouter 4 pincées de sel.'],
    ['Saisir 2 filets de poulet.', 'Saisir 4 filets de poulet.'],
    ['Verser environ 10 cl de lait.', 'Verser environ 20 cl de lait.'],
    [
      'Mélanger 200 g de farine, 3 œufs et 50 g de beurre.',
      'Mélanger 400 g de farine, 6 œufs et 100 g de beurre.',
    ],
    ['Mettre 2 œufs. Servir par quatre.', 'Mettre 4 œufs. Servir par quatre.'],
    // A container or a piece, with the name of what it holds
    ['Beurrer 2 feuilles de brick.', 'Beurrer 4 feuilles de brick.'],
    ['Couper 3 boules de mozzarella.', 'Couper 6 boules de mozzarella.'],
    ['Couper 100 g de feuilles de brick.', 'Couper 200 g de feuilles de brick.'],
    ['Ajouter 2/3 tasse de lait.', 'Ajouter 1 ⅓ tasse de lait.'],
    // Asked for: after a verb, an article, or in a list of amounts
    [
      'Faire fondre 50 g de beurre avec 10 cl de lait.',
      'Faire fondre 100 g de beurre avec 20 cl de lait.',
    ],
    ['Faire revenir un oignon et 2 gousses d’ail.', 'Faire revenir un oignon et 4 gousses d’ail.'],
    [
      'Mélanger la farine, 3 œufs, puis 50 g de beurre.',
      'Mélanger la farine, 6 œufs, puis 100 g de beurre.',
    ],
    ['Ajoutez les 200 g de riz.', 'Ajoutez les 400 g de riz.'],
    ['Cuire 10 min, ajouter 3 œufs.', 'Cuire 10 min, ajouter 6 œufs.'],
    ['Saler avec 5 g de sel.', 'Saler avec 10 g de sel.'],
    ['Ajouter 10 noix.', 'Ajouter 20 noix.'],
    ['Cuire dans 1 l de lait.', 'Cuire dans 2 l de lait.'],
    ['- 200 g de farine', '- 400 g de farine'],
    ['Pour la pâte, mélanger 200 g de farine.', 'Pour la pâte, mélanger 400 g de farine.'],
    ['Dresser chaque bol. Ajouter 3 œufs.', 'Dresser chaque bol. Ajouter 6 œufs.'],
    // An imperative in -e, the first word of its clause
    ['Ajoute 200 g de farine.', 'Ajoute 400 g de farine.'],
    ['Mets 200 g de farine.', 'Mets 400 g de farine.'],
    ['Bats 3 œufs.', 'Bats 6 œufs.'],
    ['Séparez 3 œufs.', 'Séparez 6 œufs.'],
    ['Ajouter 3 gros œufs.', 'Ajouter 6 gros œufs.'],
    ['Beurre le moule et mélange 200 g de farine.', 'Beurre le moule et mélange 400 g de farine.'],
    ['Faire fondre le beurre avec 10 cl de lait.', 'Faire fondre le beurre avec 20 cl de lait.'],
    ['Saupoudrer de 20 g de farine.', 'Saupoudrer de 40 g de farine.'],
    ['On ajoute 200 g de farine.', 'On ajoute 400 g de farine.'],
    ['Ajouter progressivement 200 g de farine.', 'Ajouter progressivement 400 g de farine.'],
    ['Ajoute ensuite tes 3 œufs.', 'Ajoute ensuite tes 6 œufs.'],
    ['Mélanger dans un saladier 200 g de farine.', 'Mélanger dans un saladier 400 g de farine.'],
    // A list, after a heading, a place or an emoji
    ['200g farine + 3 oeufs + 10cl lait', '400 g farine + 6 oeufs + 20 cl lait'],
    ['Pâte : 200 g de farine, 3 œufs', 'Pâte : 400 g de farine, 6 œufs'],
    ['Dans un bol, 3 œufs et 200 g de farine.', 'Dans un bol, 6 œufs et 400 g de farine.'],
    ['🥚 3 œufs', '🥚 6 œufs'],
    ['Ajoute 200 g de farine. 3 œufs.', 'Ajoute 400 g de farine. 6 œufs.'],
    ['Couper 1 oignon en 4, puis 2 pommes.', 'Couper 2 × oignon en 4, puis 4 pommes.'],
    ['Mélange 3 œufs et 50 g de beurre.', 'Mélange 6 œufs et 100 g de beurre.'],
    ['Fais fondre, puis verse 20 cl de lait.', 'Fais fondre, puis verse 40 cl de lait.'],
    ['Bats les œufs, incorpore 50 g de beurre.', 'Bats les œufs, incorpore 100 g de beurre.'],
  ])('« %s » doubled is « %s »', (step, expected) => {
    expect(edited(step, NAMES, 2)).toBe(expected);
  });

  test.each([
    // Articles
    'Ajouter un oignon et une pincée de sel.',
    'Ajouter un ou deux oignons.',
    // The size of a piece, a division
    "Des boulettes d'environ 30 g de bœuf.",
    'Couper en 4 pommes.',
    "Faire des boulettes de 30 g de viande et 5 g d'oignon.",
    'Former des boulettes (30 g de viande environ).',
    'Former des boulettes, 30 g de viande environ.',
    'Former 8 boulettes, 30 g de viande environ.',
    // A range or a fraction
    'Ajouter 2/3 carottes.',
    // A container or a piece of something else
    'Poser 2 feuilles de papier cuisson.',
    'Former 4 boules.',
    'Ajouter 1 noix de beurre.',
    'Ajouter 2 noix de coco.',
    'Former 4 boules de pain.',
    'Tailler 3 tranches.',
    // Each
    'Mettre 20 g de farine dans chaque bol.',
    'Compter 2 œufs et 1 c. à soupe d’huile par personne.',
    'Ajouter 3 œufs (battus) à la fois.',
    'Mettre 2 œufs, un par personne.',
    'Compter 15 minutes de cuisson par 500 g de viande.',
    'Cuire 10 min / 100 g de poulet.',
    'Cuire 10 min / 100 g de riz.',
    'Cuire 20 minutes pour 500 g de rôti.',
    'Par assiette, compter 2 œufs.',
    'Par ramequin, mettre 1 œuf.',
    'Compter 100 g de riz/pers.',
    '(2 œufs/pers.)',
    'Dans chaque bol, verser env. 10 cl de lait.',
    'Compter 2 œufs, par personne.',
    'Pour 4 personnes, compter 400 g de riz.',
    'Pour 4, cuire 400 g de riz.',
    'Verser 10 g de sel au litre.',
    '10 g de sel au litre',
    '20 g de sel au kilo de farine',
    'Ajouter 10 g de sel pour un litre.',
    'Compter 100 g de riz.',
    'Ajouter 1 carotte sur 2.',
    'Ajouter 2 oignons chacun.',
    'Compter 2 œufs/personne.',
    'Dans chaque bol, verser 10 cl de lait.',
    'Dans chaque bol, mettre 1 c. à soupe de sel et 10 cl de lait.',
    'Par personne, compter 100 g de farine.',
    // Times, temperatures, sizes
    'Cuire 10 minutes, puis 5 min à 200 °C (th. 6).',
    'Ajouter 2 cm de beurre.',
    // Two numbers for one amount
    'Ajouter 200 g à 300 g de farine.',
    '1 - 3 œufs sont battus.',
    'Dans un moule, la boule 30 g de farine.',
    // A piece, after a verb that does not speak of the whole
    'Ajouter la farine et former des boulettes avec 30 g de bœuf.',
    'Mélanger la farine, façonner des boulettes avec 30 g de bœuf.',
    'Prélève 30 g de bœuf et forme une boulette.',
    'Pesez 30 g de bœuf, roulez en boule.',
    'Avec 30 g de bœuf, former une boulette.',
    'Compte 100 g de riz.',
    'Prévoyez 100 g de riz.',
    'Déposer 1 c. à soupe de sel au centre.',
    'Étape 2 oignons : émincer.',
    // A noun or a participle that looks like a verb
    "Former des boulettes de 30 g de viande hachée et 5 g d'oignon.",
    'Déposer 1 c. à café de beurre et 1 oignon au centre.',
    'Former une boule avec la préparation et 10 g de beurre.',
    'Former une boule avec le mélange et 10 g de beurre.',
    'Prélever un peu de mélange, 10 g de beurre au centre, refermer.',
    'Compter 20 min de cuisson les 500 g de riz.',
    'Servir avec du pain grillé et 20 g de beurre.',
    'Prendre 30 g de bœuf, rouler en boule, recommencer.',
    'Ajouter 4 petits bols.',
    'Ajouter 200 g + 50 g de farine.',
    'Ajouter 1 kg 200 de farine.',
    'Ajouter entre 20 et 30 g de farine.',
    'Ajouter 2 boîtes de 400 g de petits pois.',
    'Ajouter 2 verres (30 cl de lait).',
    'Ajouter 1.200 g de farine.',
    'Ajouter vingt-deux œufs.',
    'Ajouter dix-huit œufs.',
    // Vessels that share the adjective of an ingredient
    'Répartir dans 4 petits bols.',
    // No ingredient follows
    'Ajouter les 3/4 de la farine.',
    'Ajouter 1/4 de farine.',
    'Faire 3 tours de moulin.',
    'Mélanger la farine T45 farine.',
    'Étape 2 : oignons.',
    'Couper en 2. Oignons à part.',
    'Servir.',
    '',
  ])('« %s » stays as written', (step) => {
    expect(stepEdits(step, NAMES, 2)).toEqual([]);
  });

  test('an edit is the range of the amount alone', () => {
    expect(stepEdits('Ajouter 200 g de farine.', ['farine'], 2)).toEqual([
      { start: 8, end: 13, text: '400 g' },
    ]);
  });

  test('at the portions of the recipe, or without ingredient, nothing is edited', () => {
    expect(stepEdits('Ajouter 200 g de farine.', NAMES, 1)).toEqual([]);
    expect(stepEdits('Ajouter 200 g de farine.', [], 2)).toEqual([]);
    expect(stepEdits('Ajouter 200 g de farine.', ['', ' ', '…'], 2)).toEqual([]);
  });

  test('a long step is read at once', () => {
    const started = performance.now();
    expect(stepEdits('Ajouter 200 g de farine. '.repeat(2_000), NAMES, 2)).toHaveLength(2_000);
    stepEdits('1 '.repeat(50_000), NAMES, 2);
    stepEdits('1'.repeat(100_000), NAMES, 2);
    stepEdits('a'.repeat(100_000), NAMES, 2);
    stepEdits(`2${' '.repeat(100_000)}oignons`, NAMES, 2);
    expect(performance.now() - started).toBeLessThan(3_000);
  });
});
