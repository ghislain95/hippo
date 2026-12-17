import { stem } from '@/features/recipe/words';

/** The aisles of a shop, in the order they are walked (RG-109); their titles are in `texts.ts`. */
export const AISLES = [
  'produce',
  'bakery',
  'dairy',
  'meat',
  'grocery',
  'frozen',
  'drinks',
  'household',
  'other',
] as const;

export type Aisle = (typeof AISLES)[number];

/**
 * The words of each aisle, to complete when daily use shows one missing. Compared without plural,
 * accents nor small words, « pâté » and « pâtes » excepted (`wordKey`).
 */
export const WORDS: Record<Exclude<Aisle, 'other'>, string> = {
  produce:
    'ail, oignon, échalote, échalion, ciboule, cébette, carotte, navet, poireau, pomme, poire, ' +
    'banane, orange, citron, clémentine, mandarine, pamplemousse, pomelo, raisin, fraise, ' +
    'framboise, myrtille, mûre, groseille, cassis, cerise, abricot, pêche, nectarine, brugnon, ' +
    'prune, mirabelle, quetsche, melon, pastèque, ananas, mangue, papaye, kiwi, kaki, avocat, ' +
    'grenade, figue, litchi, coing, fruit, rhubarbe, tomate, concombre, courgette, aubergine, ' +
    'poivron, piment, salade, laitue, scarole, batavia, mâche, roquette, mesclun, épinard, oseille, ' +
    'chou, pak choï, kale, brocoli, romanesco, céleri, fenouil, endive, artichaut, asperge, ' +
    'betterave, radis, panais, salsifis, courge, potiron, potimarron, butternut, citrouille, ' +
    'champignon, cèpe, girolle, morille, pleurote, shiitake, patate, topinambour, manioc, blette, ' +
    'cresson, rutabaga, fève, haricot, légume, herbe, persil, coriandre, basilic, menthe, ' +
    'ciboulette, aneth, thym, romarin, laurier, sauge, estragon, cerfeuil, gingembre, citronnelle, ' +
    'pousse, germe, graine germée, bouquet garni, pomme de terre, petit pois, pois gourmand, ' +
    'noix de coco, cive',
  bakery:
    'pain, baguette, brioche, croissant, viennoiserie, pita, naan, bagel, bun, focaccia, ciabatta, ' +
    'fougasse, chouquette, chausson, beignet, crêpe, blini, gaufre, gâteau, tarte, quiche, pizza',
  dairy:
    'lait, beurre, margarine, ghee, saindoux, crème, œuf, yaourt, yogourt, skyr, faisselle, kéfir, fromage, ' +
    'parmesan, pecorino, grana, gruyère, emmental, comté, beaufort, cantal, tomme, mozzarella, ' +
    'burrata, feta, ricotta, mascarpone, halloumi, paneer, brousse, brocciu, chèvre, roquefort, ' +
    'gorgonzola, fourme, camembert, brie, munster, maroilles, raclette, reblochon, morbier, ' +
    'cheddar, gouda, édam, mimolette, boursin, saint-nectaire, saint-marcellin, saint-môret, ' +
    'bleu d’Auvergne, bleu de Bresse, tofu, tempeh, houmous, tarama, tzatziki, brick, ' +
    'petit suisse, pâte feuilletée, pâte brisée, pâte sablée, pâte filo, pâte à pizza, pâte à tarte',
  meat:
    'viande, bœuf, veau, porc, agneau, poulet, dinde, canard, oie, lapin, pintade, caille, ' +
    'chevreuil, sanglier, volaille, steak, bavette, onglet, entrecôte, rumsteck, rosbif, ' +
    'tournedos, paleron, jarret, échine, travers, escalope, côtelette, rôti, gigot, magret, ' +
    'gésier, foie, moelle, poitrine, lard, lardon, jambon, jambonneau, bacon, pancetta, coppa, ' +
    'speck, prosciutto, bresaola, salami, mortadelle, rosette, saucisse, saucisson, chorizo, ' +
    'merguez, chipolata, boudin, andouille, andouillette, boulette, nugget, rillettes, terrine, ' +
    'pâté, faux-filet, filet mignon, petit salé, cordon bleu, noix de veau, noix de porc, ' +
    'noix de jambon, poisson, saumon, truite, cabillaud, colin, merlu, merlan, bar, daurade, ' +
    'dorade, sole, lotte, raie, turbot, flétan, églefin, haddock, rouget, espadon, maquereau, ' +
    'hareng, crevette, gambas, langoustine, homard, crabe, écrevisse, surimi, moule, huître, ' +
    'palourde, coque, bulot, calamar, calmar, encornet, poulpe, seiche, pétoncle, limande, rognon, lieu noir, lieu jaune, ' +
    'thon frais, thon rouge, Saint-Jacques, noix de Saint-Jacques, fruit de mer, œuf de lump, œuf de saumon, ' +
    'œuf de truite, allumette de jambon, allumette de lardon',
  grocery:
    'riz, pâtes, spaghetti, tagliatelle, linguine, fettuccine, penne, fusilli, farfalle, ' +
    'rigatoni, macaroni, coquillette, lasagne, cannelloni, ravioli, tortellini, gnocchi, nouille, ' +
    'ramen, soba, udon, vermicelle, semoule, boulgour, quinoa, couscous, polenta, épeautre, orge, ' +
    'blé, sarrasin, avoine, flocon, céréale, muesli, granola, tapioca, farine, maïzena, amidon, ' +
    'fécule, levure, levain, pickles, bicarbonate, gélatine, agar, sucre, cassonade, vergeoise, mélasse, miel, ' +
    'confiture, gelée, compote, caramel, chocolat, cacao, praliné, pralin, nougat, meringue, ' +
    'vanille, sel, poivre, épice, cannelle, cumin, curry, curcuma, paprika, cayenne, muscade, ' +
    'safran, cardamome, girofle, badiane, anis, fenugrec, nigelle, sumac, zaatar, genièvre, ' +
    'garam, massala, colombo, origan, hanout, huile, vinaigre, moutarde, mayonnaise, ketchup, ' +
    'sauce, pesto, tapenade, harissa, sriracha, sambal, wasabi, raifort, tabasco, miso, nuoc, ' +
    'mirin, dashi, tamarin, tahini, tahin, nori, wakame, algue, bouillon, fumet, concentré, ' +
    'coulis, passata, pulpe, purée, soupe, velouté, gaspacho, lentille, pois, flageolet, maïs, ' +
    'choucroute, palmier, olive, câpre, cornichon, thon, sardine, anchois, amande, noisette, noix, ' +
    'cajou, pécan, pistache, cacahuète, pignon, graine, sésame, lin, chia, coco, marron, ' +
    'châtaigne, pruneau, datte, cranberry, biscuit, cookie, spéculoos, boudoir, madeleine, ' +
    'biscotte, cracker, chips, popcorn, tortilla, wrap, chapelure, croûton, café, thé, tisane, ' +
    'infusion, chicorée, bonbon, germe de blé, lait de coco, lait concentré, lait en poudre, ' +
    'crème de coco, crème de marron, crème balsamique, beurre de cacahuète, petit beurre, ' +
    'noix de coco râpée, tomate pelée, tomate concassée, raisin de Corinthe, pâte de curry, ' +
    'pâte à tartiner, pâte d’amande, herbes de Provence, piment d’Espelette, piment de Cayenne, ' +
    'sirop d’érable, sirop d’agave, fleur d’oranger, fond de veau, fond de volaille, ' +
    'eau de fleur d’oranger, haricot rouge, haricot blanc, haricot noir, oignon frit, ' +
    'pâte de piment, poudre à lever',
  frozen: 'glace, sorbet, glaçon, esquimau, frite, poisson pané, bâtonnet de poisson',
  drinks:
    'eau, vin, bière, cidre, champagne, prosecco, crémant, rhum, vodka, gin, tequila, whisky, ' +
    'cognac, armagnac, calvados, porto, marsala, martini, pastis, kirsch, saké, liqueur, sirop, ' +
    'soda, coca, cola, limonade, orangeade, tonic, kombucha, smoothie, boisson, jus d’orange, ' +
    'jus de pomme, jus de raisin, jus d’ananas, jus de fruit, jus de tomate, jus multifruit, ' +
    'thé glacé, crème de cassis',
  household:
    'éponge, lessive, assouplissant, détergent, détartrant, javel, savon, shampoing, shampooing, ' +
    'dentifrice, déodorant, démaquillant, rasoir, mouchoir, coton, brosse, lingette, serviette, ' +
    'tampon, couche, vaisselle, nettoyant, désinfectant, papier, aluminium, alu, sopalin, sac, ' +
    'film, gant, gobelet, ampoule, bougie, allumette, litière, croquette, balai, terreau, engrais, ' +
    'pansement, essuie-tout, gel douche, gel hydroalcoolique, fil dentaire, cure-dent, ' +
    'eau de Javel, vinaigre ménager, crème solaire, crème hydratante, crème à raser, crème pour les mains, lait démaquillant, moule à muffin, moule à gâteau, ' +
    'mousse à raser',
};

const FROZEN: ReadonlySet<string> = new Set(
  ['surgelé', 'surgelée', 'congelé', 'congelée'].map(stem),
);

/** What takes a fruit, a vegetable or a herb to the tins and the spices: « thym séché ». */
const PRESERVED: ReadonlySet<string> = new Set(
  [
    ...[
      'sec',
      'sèche',
      'séché',
      'séchée',
      'moulu',
      'moulue',
      'poudre',
      'lyophilisé',
      'lyophilisée',
    ],
    ...['flocon', 'boîte', 'conserve', 'bocal', 'confit', 'confite', 'mariné', 'marinée', 'sirop'],
  ].map(stem),
);

const SMALL_WORDS: ReadonlySet<string> = new Set(
  ['de', 'd', 'du', 'des', 'la', 'le', 'les', 'l', 'a', 'au', 'aux', 'en', 'et'].map(stem),
);

/** The words of a name as the aisles compare them. */
function wordsOf(name: string): string[] {
  return (
    name
      .normalize('NFC')
      .toLowerCase()
      .match(/\p{L}+/gu) ?? []
  )
    .map((word) => {
      if (/^pâtés?$/.test(word)) {
        return 'pâté';
      }
      return /^p[âa]tes$/.test(word) ? 'pâtes' : stem(word);
    })
    .filter((word) => !SMALL_WORDS.has(word));
}

export function wordKey(words: string): string {
  return wordsOf(words).join(' ');
}

const AISLE_OF: ReadonlyMap<string, Aisle> = new Map(
  AISLES.flatMap((key) =>
    key === 'other' ? [] : WORDS[key].split(', ').map((words) => [wordKey(words), key] as const),
  ),
);

/** The most words of an entry: « noix de coco râpée ». */
const LONGEST = 3;

/** Where a name is found in a shop; « Autres » when none of its words is known (design D5). */
export function aisleOf(name: string): Aisle {
  const words = wordsOf(name);
  if (words.some((word) => FROZEN.has(word))) {
    return 'frozen';
  }
  // The cheese; « cordon bleu » and « stylo bleu » are none.
  if (words.join(' ') === 'bleu') {
    return 'dairy';
  }
  const aisle = firstKnown(words);
  return aisle === 'produce' && words.some((word) => PRESERVED.has(word)) ? 'grocery' : aisle;
}

/** From the first word on, the longest entry that starts there: « purée de pommes de terre ». */
function firstKnown(words: readonly string[]): Aisle {
  for (const at of words.keys()) {
    for (let length = LONGEST; length > 0; length -= 1) {
      const aisle = AISLE_OF.get(words.slice(at, at + length).join(' '));
      if (aisle !== undefined) {
        return aisle;
      }
    }
  }
  return 'other';
}
