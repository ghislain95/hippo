import { ingredientsOf } from './stepIngredients';

/** « 200 g farine » is a quantity then a name; « – sel » an ingredient without quantity. */
function recipe(...lines: string[]) {
  return lines.map((line) => {
    const [, quantity = '', name = ''] = /^(–|[\d,/]+(?: (?:g|cl|kg))?) (.+)$/u.exec(line) ?? [];
    return { name, quantity: quantity === '–' ? null : quantity };
  });
}

const recalled = (step: string, ...lines: string[]) =>
  ingredientsOf(step, recipe(...lines)).map(({ quantity, name }) => `${quantity} ${name}`);

const PANTRY = [
  '200 g farine',
  '3 œufs',
  '100 g beurre',
  '25 cl lait',
  '2 oignons',
  '3 cl huile d’olive',
  '40 g parmesan râpé',
  '1 citron non traité',
  '300 g petits pois',
  '1 kg pommes de terre',
  '2 filets de poulet',
  '1 chou-fleur',
];

describe('A step of a recipe recalls the quantities of what it names', () => {
  test('A step recalls the quantities it needs', () => {
    expect(recalled('Mélanger la farine et les œufs.', '200 g farine', '3 œufs')).toEqual([
      '200 g farine',
      '3 œufs',
    ]);
  });

  test('A doubt recalls nothing', () => {
    expect(recalled('Ajouter le beurre.', '100 g beurre', '50 g beurre')).toEqual([]);
  });

  test('The longest name wins', () => {
    expect(recalled('Saupoudrer de sucre glace.', '100 g sucre', '20 g sucre glace')).toEqual([
      '20 g sucre glace',
    ]);
  });

  test('the ingredients are in the order of the recipe, each once', () => {
    expect(
      recalled('Battre les œufs, ajouter la farine, puis des œufs battus.', ...PANTRY),
    ).toEqual(['200 g farine', '3 œufs']);
  });

  test.each<[step: string, expected: string[]]>([
    // Plurals, accents, ligatures, capitals
    ["Casser l'œuf.", ['3 œufs']],
    ['Casser les oeufs.', ['3 œufs']],
    ['Émincer l’oignon.', ['2 oignons']],
    ['OIGNONS : émincer.', ['2 oignons']],
    // The noun of a longer name, its adjective left out or given
    ['Râper le parmesan.', ['40 g parmesan râpé']],
    ['Ajouter le parmesan râpé.', ['40 g parmesan râpé']],
    ['Presser le citron.', ['1 citron non traité']],
    ["Chauffer l'huile.", ['3 cl huile d’olive']],
    ["Chauffer l'huile d'olive.", ['3 cl huile d’olive']],
    ['Éplucher les pommes de terre.', ['1 kg pommes de terre']],
    ['Ajouter les petits pois.', ['300 g petits pois']],
    ['Saisir les filets de poulet.', ['2 filets de poulet']],
    ['Cuire le chou-fleur.', ['1 chou-fleur']],
    // What may stand around a name
    ['Ajouter 50 g de beurre, puis 3 œufs.', ['3 œufs', '100 g beurre']],
    ['Verser 2 c. à soupe de lait.', ['25 cl lait']],
    ['Incorporer la moitié de la farine.', ['200 g farine']],
    ["Arroser d'huile.", ['3 cl huile d’olive']],
    ['Mélanger farine et beurre.', ['200 g farine', '100 g beurre']],
    ['Verser le lait chaud sur la farine tamisée.', ['200 g farine', '25 cl lait']],
    ['Ajouter la farine petit à petit.', ['200 g farine']],
    ['Ajouter la farine progressivement.', ['200 g farine']],
    ['Faire revenir les oignons à feu doux.', ['2 oignons']],
    ['Monter les blancs d’œufs.', ['3 œufs']],
    ['Quand le beurre est fondu, servir.', ['100 g beurre']],
    // « au » and « à la » before a tool or a place, « en » before a shape
    ['Cuire les oignons au four.', ['2 oignons']],
    ['Fondre le beurre au bain-marie.', ['100 g beurre']],
    ['Ajouter la farine au mélange.', ['200 g farine']],
    ['Battre les œufs au fouet.', ['3 œufs']],
    ['Mettre le beurre au frais.', ['100 g beurre']],
    ['Faire dorer les oignons à la poêle.', ['2 oignons']],
    ["Cuire les pommes de terre à l'eau bouillante.", ['1 kg pommes de terre']],
    ['Ajouter le beurre en morceaux.', ['100 g beurre']],
    ['Verser le lait en remuant.', ['25 cl lait']],
    // « du », « des » and « de la » after a verb, a part, a link
    ['Ajouter du beurre et de la farine.', ['200 g farine', '100 g beurre']],
    ['Ajoute des oignons émincés et du lait.', ['25 cl lait', '2 oignons']],
    ['Cuire avec du beurre.', ['100 g beurre']],
    ['Ajouter ensuite des œufs.', ['3 œufs']],
    // What an infinitive asks for, one after the other
    ['Mélanger œufs, beurre et farine.', ['200 g farine', '3 œufs', '100 g beurre']],
    [
      'Dans un bol, mélangez beurre, farine et lait.',
      ['200 g farine', '100 g beurre', '25 cl lait'],
    ],
    ['Réserver le quart des oignons.', ['2 oignons']],
    ['Ajouter le jus du citron.', ['1 citron non traité']],
  ])('« %s » recalls %j', (step, expected) => {
    expect(recalled(step, ...PANTRY)).toEqual(expected);
  });

  test.each<[step: string, ...recipe: string[]]>([
    // Another thing, that starts or ends as the ingredient does
    ['Ajouter le beurre de cacahuète.', '100 g beurre'],
    ['Ajouter le beurre de cacahuètes.', '30 g cacahuètes'],
    ['Saupoudrer de sucre glace.', '100 g sucre'],
    ['Saupoudrer de sucre vanillé.', '100 g sucre'],
    ['Verser le lait de coco.', '25 cl lait'],
    ['Verser le lait en poudre.', '25 cl lait'],
    ['Étaler la sauce tomate.', '4 tomates'],
    ['Faire un beurre noisette.', '30 g noisettes'],
    ['Faire un beurre noisette.', '100 g beurre'],
    ['Cuire le chou-fleur.', '1 chou'],
    ['Cuire le chou.', '1 chou-fleur'],
    ['Ajouter le beurre demi-sel.', '5 g sel'],
    ['Ajouter les petits pois.', '200 g pois chiches'],
    ["Verser l'huile d'olive.", '50 g olives noires'],
    ['Ajouter les pommes de terre.', '3 pommes'],
    ["Ajouter deux louches d'eau de cuisson.", '50 cl eau'],
    ['Verser le bouillon de poulet.', '1 poulet'],
    ['Servir avec une glace à la vanille.', '1 vanille'],
    ['Servir la tarte aux pommes.', '3 pommes'],
    ['Étaler la pâte.', '100 g pâté'],
    ['Étaler la pâte.', '400 g pâtes'],
    // Another kind of the same
    ['Ajouter le citron vert.', '1 citron non traité'],
    ['Fondre le chocolat blanc.', '100 g chocolat noir'],
    // The name not whole enough
    ['Saisir le poulet.', '2 filets de poulet'],
    ['Saisir les filets.', '2 filets de poulet'],
    ['Ajouter les pois.', '300 g petits pois'],
    // A part of a name that another ingredient holds too
    ['Ajouter le sucre.', '100 g sucre roux', '20 g sucre glace'],
    ['Mélanger le beurre et le sucre.', '120 g cassonade', '8 g sucre vanillé'],
    ['Ajouter le sucre.', '20 g sucre glace'],
    ["Chauffer l'huile.", '50 cl huile de friture'],
    ['Verser l’huile.', '3 cl huile d’olive', '1 cl huile de sésame'],
    ['Ajouter les noix.', '50 g noix de coco râpée', '30 g cerneaux de noix'],
    ['Ajouter le citron.', '1 citron vert', '3 cl jus de citron'],
    // Shared by two ingredients, one without quantity
    ['Ajouter le beurre.', '100 g beurre', '– beurre'],
    // A verb, a thing done without
    ['Beurre le moule.', '100 g beurre'],
    ['Farine un plan de travail.', '200 g farine'],
    ['Cuire sans huile.', '3 cl huile d’olive'],
    // The first noun of a name is the one of what is being made, too
    ['Verser la sauce.', '3 cl sauce soja'],
    ['Laisser reposer la pâte.', '100 g pâte à tartiner'],
    ['Étaler la pâte.', '1 pâte feuilletée'],
    ['Laisser réduire le jus.', '3 cl jus de citron'],
    ['Monter les blancs en neige.', '2 blancs de poulet'],
    ['Ajouter les jaunes.', '3 jaunes d’œufs'],
    ['Fouetter la crème.', '20 cl crème liquide'],
    ['Verser le mélange.', '20 g mélange quatre épices'],
    ['Verser le mélange.', '1 mélange'],
    ['Verser le sirop.', '3 cl sirop d’érable'],
    ['Verser le bouillon.', '50 cl bouillon de volaille'],
    ['Verser le fond.', '20 cl fond de veau'],
    ['Ajouter la poudre.', '50 g poudre d’amandes'],
    ['Ajouter la purée.', '100 g purée de tomates'],
    ['Farcir la garniture.', '100 g garniture forestière'],
    ["Ajouter l'eau.", '2 cl eau de fleur d’oranger'],
    ['Éplucher les pommes.', '1 kg pommes de terre'],
    ['Concasser les noix.', '50 g noix de coco râpée'],
    ['Griller les graines.', '20 g graines de sésame'],
    ['Laver les feuilles.', '5 feuilles de menthe'],
    ['Ajouter le beurre.', '50 g beurre de cacahuète'],
    ['Garnir le pain.', '4 pains au lait'],
    // A dish named after it
    ['Étaler la crème au beurre.', '20 cl crème liquide'],
    ['Étaler la crème au beurre.', '20 cl crème'],
    ['Étaler la crème au chocolat.', '20 cl crème liquide'],
    ['Étaler la crème à la vanille.', '20 cl crème'],
    ['Servir le riz au lait.', '200 g riz rond'],
    ['Servir le riz aux légumes.', '200 g riz rond'],
    ["Servir le poulet à l'orange.", '1 poulet'],
    ['Servir le poulet en sauce.', '1 poulet'],
    ['Fondre le chocolat pâtissier.', '100 g chocolat blanc'],
    // A verb that starts its sentence, and the one that goes with it
    ['Beurre et farine le moule.', '100 g beurre', '200 g farine'],
    ['Huile et farine le moule.', '3 cl huile d’olive', '200 g farine'],
    ['Sucre et réserve.', '100 g sucre'],
    ['Sale et poivre.', '5 g poivre'],
    ['Rince les fraises et sucre légèrement.', '100 g sucre', '250 g framboises'],
    ['Fais fondre le chocolat et sucre légèrement.', '100 g sucre'],
    ['Mélange, sucre et réserve.', '100 g sucre'],
    ['farine + beurre', '200 g farine', '100 g beurre'],
    // What comes of it, not the thing
    ['Ajouter le fond de veau.', '500 g veau'],
    ['Verser le jus de cuisson du poulet.', '1 poulet'],
    ['Verser le jus de cuisson des 2 poulets.', '2 poulets'],
    ['Récupérer la graisse de la viande.', '500 g viande'],
    ["Garder l'eau des pommes de terre.", '1 kg pommes de terre'],
    ['Verser le jus du poulet.', '1 poulet'],
    ['Saisir les blancs de poulet.', '1 poulet'],
    // The water things cook in
    ["Cuire les pâtes dans l'eau bouillante.", '30 cl eau'],
    ["Cuire les pâtes dans de l'eau.", '30 cl eau'],
    ["Cuire les pâtes dans 1,5 l d'eau.", '30 cl eau'],
    ['Cuire sans ajouter le beurre.', '100 g beurre'],
    ['Ne pas ajouter le beurre.', '100 g beurre'],
    ["Couvrir d'eau froide.", '30 cl eau'],
    ["Rincer le riz sous l'eau froide.", '30 cl eau'],
    ["Passer les œufs sous l'eau froide.", '30 cl eau'],
    ["Quand l'eau est bouillante, saler.", '30 cl eau'],
    ["Saler l'eau.", '30 cl eau'],
    ["Jeter l'eau.", '30 cl eau'],
    ["Verser le riz dans l'eau.", '30 cl eau'],
    ["Recouvrez les légumes avec l'eau.", '30 cl eau'],
    ["Faire bouillir de l'eau.", '100 cl eau'],
    ["Faire bouillir l'eau.", '100 cl eau'],
    ["Porter de l'eau à ébullition.", '100 cl eau'],
    ["Ajouter un peu d'eau si la pâte est sèche.", '30 cl eau'],
    // A family, where the list has one of them and others
    ['Parsemer de fromage râpé.', '200 g fromage blanc', '80 g gruyère râpé'],
    ['Ajouter les légumes.', '100 g légumes secs', '3 carottes', '2 poireaux'],
    ['Ajouter les fruits.', '100 g fruits rouges', '2 bananes'],
    ['Ajouter les herbes.', '10 g herbes fraîches', '5 g persil'],
    ['Ajouter les épices.', '5 g épices douces', '3 g cumin'],
    ['Ajouter le poisson.', '300 g poisson blanc', '200 g crevettes'],
    ['Ajouter la viande.', '300 g viande hachée', '100 g lardons'],
    // The dish, or what is being made
    ['Servir le curry avec le riz.', '10 g curry'],
    ['Servir le chili.', '5 g chili'],
    ['Servir le colombo.', '10 g colombo'],
    ["Fouetter jusqu'à obtenir une crème.", '20 cl crème'],
    ["Mixer les amandes jusqu'à obtenir une farine.", '200 g farine'],
    // A verb after a comma: the infinitive before it is not what the sentence asks
    ['Laisse reposer, sucre et réserve.', '100 g sucre'],
    ['Avant de servir, sucre et réserve.', '100 g sucre'],
    ['Mélanger la pâte. Sucre et réserve.', '100 g sucre'],
    // Without quantity
    ['Ajouter le sel.', '– sel'],
    // Names that say nothing
    ['Verser dans un plat, le couvrir.', '2 un reste', '3 le jus', '1 …'],
    ['Servir.', '100 g beurre'],
    ['', '100 g beurre'],
  ])('« %s » recalls nothing of %s', (step, ...lines) => {
    expect(recalled(step, ...lines)).toEqual([]);
  });

  test.each<[step: string, lines: string[], expected: string[]]>([
    // Given whole, a name is its own, whatever starts as it does
    ['Ajouter le sucre.', ['100 g sucre', '20 g sucre glace'], ['100 g sucre']],
    [
      'Mélanger le sucre et le sucre glace.',
      ['100 g sucre', '20 g sucre glace'],
      ['100 g sucre', '20 g sucre glace'],
    ],
    ['Ajouter le beurre.', ['100 g beurre', '50 g beurre de cacahuète'], ['100 g beurre']],
    [
      'Ajouter le beurre de cacahuète.',
      ['100 g beurre', '50 g beurre de cacahuète', '30 g cacahuètes'],
      ['50 g beurre de cacahuète'],
    ],
    // A longer name without quantity takes its words all the same
    ['Saupoudrer de sucre glace.', ['100 g sucre', '– sucre glace'], []],
    ["Verser l'huile d'olive.", ['50 g olives noires', '– huile d’olive'], []],
    // In doubt at one place, certain at another
    ['Beurre le moule. Ajouter le beurre.', ['100 g beurre'], ['100 g beurre']],
    ['Cuire les pâtes.', ['400 g pâtes', '1 pâte brisée'], ['400 g pâtes']],
    ['Étaler la pâte brisée.', ['400 g pâtes', '1 pâte brisée'], ['1 pâte brisée']],
    // A name that must be given whole
    ['Verser la crème liquide.', ['20 cl crème liquide'], ['20 cl crème liquide']],
    ['Verser la sauce soja.', ['3 cl sauce soja'], ['3 cl sauce soja']],
    ['Étaler la pâte à tartiner.', ['100 g pâte à tartiner'], ['100 g pâte à tartiner']],
    ['Ajouter le jus de citron.', ['3 cl jus de citron', '1 citron'], ['3 cl jus de citron']],
    ["Dans un bol, mélanger la farine et l'eau.", ['30 cl eau'], ['30 cl eau']],
    ["Verser l'eau.", ['30 cl eau'], ['30 cl eau']],
    ["Ajouter la farine, l'eau et le sel.", ['30 cl eau'], ['30 cl eau']],
    ['Saupoudrer de sucre vanillé.', ['8 g sucre vanillé'], ['8 g sucre vanillé']],
    ['Ajouter le sucre.', ['100 g sucre roux', '– sel'], ['100 g sucre roux']],
    [
      'Mélanger œufs, sucre et farine.',
      ['200 g farine', '3 œufs', '100 g sucre'],
      ['200 g farine', '3 œufs', '100 g sucre'],
    ],
    [
      'Ajouter sucre, farine et levure.',
      ['200 g farine', '100 g sucre', '5 g levure chimique'],
      ['200 g farine', '100 g sucre', '5 g levure chimique'],
    ],
  ])('« %s » with %j recalls %j', (step, lines, expected) => {
    expect(recalled(step, ...lines)).toEqual(expected);
  });

  test.each<[step: string, ...recipe: string[]]>([
    ['Verser la sauce soja.', '3 cl sauce soja sucrée'],
    ['Ajouter la crème fraîche.', '20 cl crème fraîche épaisse'],
    ['Verser la crème liquide.', '20 cl crème liquide entière'],
    ['Ajouter la noix de coco.', '50 g noix de coco râpée'],
    ['Verser la crème.', '20 cl crème'],
    ['Éplucher les pommes.', '3 pommes'],
    ['Concasser les noix.', '50 g noix'],
    ['Émietter le fromage.', '150 g fromage de chèvre'],
    ["Ajouter 10 cl d'eau.", '10 cl eau'],
  ])('« %s » forgets %s: its name may be another thing', (step, ...lines) => {
    expect(recalled(step, ...lines)).toEqual([]);
  });

  test.each([
    ...['crème', 'sauce', 'pâte', 'jus', 'bouillon', 'sirop', 'mélange', 'curry', 'chili'],
    ...['colombo', 'fromage', 'viande', 'poisson', 'légume', 'fruit', 'herbe', 'épice', 'blanc'],
    ...['feuille', 'graine', 'noix', 'pois', 'pomme', 'moule', 'maïs', 'pain', 'salade'],
  ])('« %s » alone is a doubt, first word of a longer name or not', (name) => {
    expect(recalled(`Ajouter le ${name}.`, `100 g ${name}`)).toEqual([]);
    expect(recalled(`Ajouter le ${name}.`, `100 g ${name} fin`)).toEqual([]);
  });

  test('a long step is read at once', () => {
    const lines = Array.from(
      { length: 60 },
      (_, index) => `${index + 1} g épice${'abc'[index % 3]}`,
    );
    const started = performance.now();
    recalled('Ajouter la farine et le beurre. '.repeat(2_000), ...PANTRY, ...lines);
    recalled('beurre'.repeat(20_000), ...PANTRY);
    recalled(`beurre${' '.repeat(100_000)}de lait`, ...PANTRY);
    expect(performance.now() - started).toBeLessThan(3_000);
  });
});
