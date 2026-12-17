// The aisle of a name (shopping-list-screen, design D5), without network nor AI.
import { AISLES, aisleOf, WORDS, wordKey, type Aisle } from './aisles';
import { aisleTitles } from './texts';

describe('The list follows the aisles of a shop', () => {
  test('Each row is under its aisle', () => {
    const names = [
      'épinards frais',
      'baguette',
      'œufs',
      'blanc de poulet',
      'lait de coco',
      'petits pois surgelés',
      'vin blanc sec',
      'éponges',
      'piles AAA',
    ];

    expect(names.map(aisleOf)).toEqual(AISLES);
    expect(AISLES.map((aisle) => aisleTitles[aisle])).toEqual([
      'Fruits et légumes',
      'Pain et pâtisserie',
      'Crèmerie et œufs',
      'Viandes et poissons',
      'Épicerie',
      'Surgelés',
      'Boissons',
      'Maison',
      'Autres',
    ]);
  });

  test('A compound name goes where it is sold', () => {
    const aisles = [
      'pommes de terre',
      'tomates pelées',
      'bouillon de légumes',
      'jus de citron',
      'beurre de cacahuète',
      'pâté de campagne',
      'pâtes',
    ].map((name) => aisleTitles[aisleOf(name)]);

    expect(aisles).toEqual([
      'Fruits et légumes',
      'Épicerie',
      'Épicerie',
      'Fruits et légumes',
      'Épicerie',
      'Viandes et poissons',
      'Épicerie',
    ]);
  });

  test.each<[Aisle, string[]]>([
    [
      'produce',
      [
        ...['Pomme de terre', 'patate douce', 'petits pois', 'haricots verts', 'citron vert'],
        ...['poivron rouge', 'ail', 'feuilles de menthe', 'chou-fleur', 'noix de coco', 'ananas'],
        ...['tomates cerises', 'gingembre frais', 'pois gourmands', 'radis', "gousses d'ail"],
        ...['fruits de la passion', 'raisin', 'bananes bien mûres', 'bouquet garni', 'échalion'],
        ...['scarole', 'carottes râpées', 'fruits rouges', 'mirabelles', 'fleurs de courgette'],
      ],
    ],
    ['bakery', ['pain de mie', 'pains au chocolat', 'brioche', 'pain d’épices', 'croissants']],
    [
      'dairy',
      [
        ...['pâte feuilletée', 'pâte à pizza', 'tofu', 'oeufs', 'blancs d’œufs', 'crème fraîche'],
        ...['beurre demi-sel', 'parmesan râpé', 'fromage blanc', 'chèvre frais', 'lait entier'],
        ...['petits suisses', 'feuilles de brick', 'lait d’amande', 'bleu', 'fromage bleu'],
        ...['bleu d’Auvergne', 'houmous', 'boîte de 6 œufs', 'saint-nectaire', 'crème de soja'],
      ],
    ],
    [
      'meat',
      [
        ...[
          'pétoncles',
          'saumon fumé',
          'lardons',
          'pâté',
          'pâtés',
          'steak haché',
          'noix de Saint-Jacques',
        ],
        ...['cuisses de canard', 'thon frais', 'jambon blanc', 'pavés de cabillaud', 'crevettes'],
        ...['fruits de mer', 'noix de veau', 'œufs de saumon', 'lard', 'poitrine fumée', 'boudin'],
        ...['andouillettes', 'calmars', 'confit de canard', 'cordon bleu', 'faux-filet', 'rosbif'],
        ...['viande séchée', 'chair à saucisse', 'poulet au lait de coco'],
        ...['allumettes de jambon'],
      ],
    ],
    [
      'grocery',
      [
        ...['noix de muscade', 'haricots rouges', 'crème de marrons', 'vinaigre de cidre'],
        ...["sirop d'érable", 'concentré de tomate', 'sucre vanillé', 'poivre', 'thon', 'levure'],
        ...['levure chimique', 'pates', 'pâte de curry', 'pois chiches', 'noix', 'noix de cajou'],
        ...['crème de coco', 'gingembre en poudre', 'fond de veau', 'fleur de sel', 'riz', 'maïs'],
        ...[
          'café',
          'thé vert',
          'lait concentré',
          'raisins secs',
          'herbes de Provence',
          'sucre glace',
        ],
        ...["huile d'olive", 'vinaigre de vin', 'spaghetti', 'coulis de tomates', 'amandes'],
        ...['graines de coriandre', 'pâte à tartiner', "piment d'Espelette", 'tomates en conserve'],
        ...['fruits secs', 'tomates en boîte', 'petits pois en boîte', 'noix de coco râpée'],
        ...['thym séché', 'basilic séché', 'piment de Cayenne', 'crème balsamique'],
        ...['fumet de poisson', 'blé', 'garam masala', 'purée de pommes de terre', 'citron confit'],
        ...['pêches au sirop', 'abricots secs', 'cœurs de palmier', 'lait en poudre', 'farfalle'],
        ...['germe de blé', 'graines de chia', 'raisins de Corinthe', 'cubes de bouillon', 'soupe'],
        ...['haricots blancs', "eau de fleur d'oranger", 'oignons frits', 'poudre à lever'],
      ],
    ],
    [
      'frozen',
      [
        'épinards surgelés',
        'glace à la vanille',
        'frites',
        'fruits rouges congelés',
        'thon surgelé',
      ],
    ],
    ['drinks', ["jus d'orange", 'eau gazeuse', 'bière', 'cidre', 'sirop de menthe', 'vin rouge']],
    [
      'household',
      [
        ...['essuie-tout', 'papier toilette', 'liquide vaisselle', 'eau de Javel', 'lessive'],
        ...['sacs-poubelle', 'papier cuisson', 'dentifrice', 'vinaigre ménager', 'film étirable'],
        ...['crème hydratante', 'crème solaire', 'après-shampoing', 'gel douche', 'papier alu'],
      ],
    ],
    ['other', ['piles', 'ficelle', '', '🍋', 'pâte', 'stylo bleu']],
  ])('%s', (aisle, names) => {
    expect(names.map((name) => [name, aisleOf(name)])).toEqual(names.map((name) => [name, aisle]));
  });

  test('a word is in one aisle only', () => {
    const keys = Object.values(WORDS).flatMap((words) => words.split(', ').map(wordKey));

    expect(keys.filter((key, at) => keys.indexOf(key) !== at)).toEqual([]);
    expect(keys).not.toContain('');
  });
});
