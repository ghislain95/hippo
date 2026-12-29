// What an American measure is worth in metric (RG-166, metric-measures design D1), without AI: a closed
// list of units, and the weight of a cup of the ingredients whose name leaves no doubt.
import { isLeadingAdjective, stem, stems, wordsOf } from './words';

/** What one unit is worth, in grams or in millilitres. */
export type MetricSize = { unit: 'g' | 'ml'; size: number };

const OUNCE = 28.35;
const POUND = 453.6;
/** NIST, « Metric Kitchen: Cooking Measurement Equivalencies ». */
const FLUID_OUNCE_ML = 30;
const CUP_ML = 240;

/** The words after which « tasse » is not the measure: « tasse à café ». */
const OTHER_CUPS = new Set(['a', 'the', 'cafe', 'expresso', 'espresso']);

/**
 * What one of the unit at the start of these words is worth, for this ingredient; null for anything else
 * than ounces, pounds and cups. « Livre » is 500 or 454 g, a spoon is one everywhere: not converted.
 */
export function metricSize(rest: string, name: string): MetricSize | null {
  const words = wordsOf(rest);
  // « 1/4 de tasse »
  const [unit = '', next = ''] = words[0] === 'de' || words[0] === 'd' ? words.slice(1) : words;
  if (/\p{N}/u.test(rest)) {
    // « tasses de 250 ml »: it says what one is.
    return null;
  }
  switch (stem(unit)) {
    case 'oz':
    case 'once':
      return stem(next) === 'liquide' || isLiquid(name)
        ? { unit: 'ml', size: FLUID_OUNCE_ML }
        : { unit: 'g', size: OUNCE };
    case 'fl':
      return next === 'oz' ? { unit: 'ml', size: FLUID_OUNCE_ML } : null;
    case 'lb':
      return { unit: 'g', size: POUND };
    case 'tasse':
      return OTHER_CUPS.has(next) ? null : cupOf(name);
    default:
      return null;
  }
}

/** A cup in grams when the ingredient is known for certain, in millilitres otherwise: that is what it holds. */
function cupOf(name: string): MetricSize {
  const grams = cupWeight(name);
  return grams === null ? { unit: 'ml', size: CUP_ML } : { unit: 'g', size: grams };
}

type Row = {
  grams: number;
  /** The words a name starts with. */
  names: string[];
  /** Those that may follow, besides `ANYWHERE`, and leave it as it is. */
  then?: string[];
};

/** « en petits dés », « en morceaux »: said of what is weighed the same however it is cut. */
const CUT = ['en', 'dés', 'morceau', 'cube', 'petit', 'grossièrement'];

/**
 * Grams in one cup: King Arthur Baking, « Ingredient Weight Chart », read on 29 December 2026
 * (kingarthurbaking.com/learn/ingredient-weight-chart), sugar and oats to 10 g near; a pecorino takes
 * the row of the parmesan. Each row is for one cut: the words of another one are not among its own.
 */
const CUP_WEIGHTS: readonly Row[] = [
  {
    grams: 120,
    names: ['farine', 'farine de blé', 'farine de froment', 'farine à pain', 'farine de sarrasin'],
    then: [
      ...['t', 'type', 'tout', 'tous', 'usage', 'à', 'blanche', 'ordinaire', 'fluide', 'tamisée'],
      ...['non', 'blanchie'],
    ],
  },
  {
    grams: 113,
    names: ['farine complète', 'farine complète de blé', 'farine de blé complète'],
    then: ['t', 'type', 'tamisée'],
  },
  { grams: 113, names: ['farine intégrale', 'farine de blé complet', 'farine de blé entier'] },
  { grams: 106, names: ['farine de seigle'] },
  { grams: 142, names: ['farine de riz'] },
  { grams: 92, names: ["farine d'avoine"] },
  { grams: 128, names: ['farine de coco', 'farine de noix de coco'] },
  { grams: 96, names: ["farine d'amande", "poudre d'amande", 'amande en poudre'] },
  { grams: 112, names: ['maïzena', 'fécule de maïs', 'chapelure'] },
  { grams: 50, names: ['panko', 'chapelure panko', 'chapelure japonaise'] },
  { grams: 163, names: ['semoule', 'polenta'], then: ['fine', 'moyenne'] },
  {
    grams: 200,
    names: ['sucre', 'sucre de canne'],
    then: ['blanc', 'blond', 'semoule', 'cristallisé', 'granulé', 'fin', 'ordinaire', 'vanillé'],
  },
  {
    grams: 213,
    names: ['sucre roux', 'sucre brun', 'sucre de canne roux', 'cassonade', 'vergeoise'],
    then: [
      'blonde',
      'brune',
      'foncé',
      'foncée',
      'clair',
      'claire',
      'légère',
      'tassé',
      'tassée',
      'bien',
    ],
  },
  { grams: 113, names: ['sucre glace'], then: ['tamisé'] },
  { grams: 336, names: ['miel'], then: ['liquide', 'doux', 'crémeux'] },
  { grams: 340, names: ['confiture'] },
  {
    grams: 84,
    names: ['cacao', 'cacao en poudre', 'cacao non sucré en poudre', 'poudre de cacao'],
    then: ['non', 'sucré', 'amer', 'tamisé'],
  },
  {
    grams: 170,
    names: ['pépites de chocolat', 'chocolat', 'chocolat au lait'],
    then: [
      ...['noir', 'blanc', 'lait', 'au', 'mi', 'sucré', 'amer', 'haché', 'concassé', 'pâtissier'],
      ...CUT,
    ],
  },
  {
    grams: 226,
    names: ['beurre'],
    then: [
      ...['doux', 'demi', 'sel', 'salé', 'non', 'sans', 'mou', 'ramolli', 'fondu', 'froid'],
      ...['pommade', 'refroidi', 'à', 'température', 'ambiante', 'tempéré', 'clarifié'],
      ...['et', 'légèrement', 'coupé', ...CUT],
    ],
  },
  { grams: 226, names: ['mayonnaise'] },
  { grams: 270, names: ['beurre de cacahuète', "beurre d'arachide"], then: ['crémeux', 'lisse'] },
  {
    grams: 227,
    names: ['yaourt', 'yaourt à la grecque', 'ricotta', 'mascarpone', 'fromage frais'],
    then: ['nature', 'grec', 'entier', 'entière', 'brassé'],
  },
  {
    grams: 227,
    names: ['fromage à la crème', 'cream cheese'],
    then: ['ramolli', 'mou', 'à', 'température', 'ambiante'],
  },
  {
    grams: 113,
    names: [
      ...['cheddar râpé', 'cheddar fort râpé', 'cheddar doux râpé', 'emmental râpé'],
      ...['fromage cheddar râpé', 'fromage mozzarella râpé'],
    ],
  },
  { grams: 113, names: ['gruyère râpé', 'mozzarella râpée', 'fromage râpé'] },
  { grams: 100, names: ['parmesan', 'pecorino'], then: ['râpé', 'frais', 'fraîchement'] },
  {
    grams: 198,
    names: ['riz', 'riz non cuit', 'riz blanc non cuit', 'riz basmati non cuit'],
    then: [
      'blanc',
      'basmati',
      'jasmin',
      'thaï',
      'arborio',
      'rond',
      'long',
      'grain',
      'cru',
      'non',
      'à',
      'rincé',
    ],
  },
  { grams: 177, names: ['quinoa'], then: ['cru', 'blanc', 'rouge', 'rincé'] },
  { grams: 90, names: ["flocons d'avoine"], then: ['à', 'l', 'ancienne', 'cuisson', 'rapide'] },
  { grams: 149, names: ['raisins secs'], then: ['blond', 'brun', 'noir'] },
  {
    grams: 142,
    names: ['amande', 'noisette', 'cacahuète'],
    then: ['entière', 'mondée', 'émondée', 'grillée', 'nature', 'brute', 'non', 'salée'],
  },
  {
    grams: 142,
    names: ['oignon'],
    then: ['jaune', 'rouge', 'blanc', 'doux', 'haché', 'coupé', 'finement', ...CUT],
  },
  {
    grams: 113,
    names: ['noix', 'cerneaux de noix'],
    then: ['hachée', 'haché', 'concassée', 'grossièrement'],
  },
];

/**
 * What a recipe gives in fluid ounces when it says « oz »: it is measured, not weighed. Closed words as
 * above: « lait concentré » and « bouillon en poudre » are none, nor « café », which may be the beans.
 */
const LIQUIDS: readonly Omit<Row, 'grams'>[] = [
  {
    names: ['eau'],
    then: [
      'chaude',
      'froide',
      'tiède',
      'bouillante',
      'glacée',
      'gazeuse',
      'pétillante',
      'de',
      'cuisson',
    ],
  },
  {
    names: [
      ...['lait', "lait d'amande", "lait d'avoine", 'lait de soja', 'lait de coco'],
      ...['lait ribot', 'lait fermenté', 'babeurre'],
    ],
    then: ['entier', 'écrémé', 'demi', 'végétal', 'chaud', 'froid', 'tiède'],
  },
  { names: ['crème liquide', 'crème à fouetter'], then: ['entière', 'froide'] },
  {
    names: ['bouillon'],
    then: [
      ...['de', 'poulet', 'volaille', 'bœuf', 'légume', 'poisson', 'chaud', 'tiède'],
      ...[
        'faible',
        'à',
        'teneur',
        'réduite',
        'en',
        'sodium',
        'sel',
        'sans',
        'ajouté',
        'non',
        'salé',
      ],
    ],
  },
  {
    names: ['jus'],
    then: [
      ...[
        'de',
        'd',
        'citron',
        'vert',
        'jaune',
        'lime',
        'orange',
        'pamplemousse',
        'ananas',
        'pomme',
      ],
      ...['canneberge', 'cranberry', 'tomate', 'raisin', 'frais', 'fraîchement', 'pressé'],
    ],
  },
  { names: ['café noir', 'café fort', 'café chaud', 'café froid', 'café infusé', 'expresso'] },
  { names: ['vin', 'champagne', 'prosecco'], then: ['blanc', 'rouge', 'rosé', 'sec', 'doux'] },
  { names: ['bière', 'cidre'], then: ['blonde', 'brune', 'blanche', 'doux', 'brut'] },
  {
    names: [
      ...['gin', 'vodka', 'rhum', 'whisky', 'whiskey', 'bourbon', 'tequila', 'cognac', 'brandy'],
      ...['vermouth', 'triple sec', 'campari', 'aperol'],
    ],
    then: ['blanc', 'brun', 'ambré', 'sec', 'rouge', 'doux'],
  },
  { names: ['sauce soja'], then: ['sucrée', 'salée', 'claire', 'foncée'] },
  {
    names: ['vinaigre'],
    then: ['de', 'cidre', 'vin', 'riz', 'blanc', 'rouge', 'balsamique', 'xérès', 'alcool'],
  },
  { names: ['liqueur'], then: ['de', 'd', 'café', 'orange'] },
  { names: ['sirop simple', 'sirop de sucre', "sirop d'érable"] },
  {
    names: ['huile'],
    then: [
      ...['de', 'd', 'olive', 'tournesol', 'colza', 'arachide', 'sésame', 'végétale', 'neutre'],
      ...['vierge', 'extra'],
    ],
  },
];

/** What changes nothing, whatever it is said of. */
const ANYWHERE = ['bio', 'divisé', 'divisée', 'restant', 'restante'];

/** One name of a row, ready to be compared. */
type Entry<Kind> = { words: string[]; then: ReadonlySet<string>; row: Kind };

/** The longest names first: « sucre glace » is no « sucre ». */
function entriesOf<Kind extends Omit<Row, 'grams'>>(rows: readonly Kind[]): Entry<Kind>[] {
  return rows
    .flatMap((row) =>
      row.names.map((name) => ({
        words: wordsOf(name).map(stem),
        then: stems(...ANYWHERE, ...(row.then ?? [])),
        row,
      })),
    )
    .sort((one, other) => other.words.length - one.words.length);
}

const WEIGHT_ENTRIES = entriesOf(CUP_WEIGHTS);
const LIQUID_ENTRIES = entriesOf(LIQUIDS);

/** « farine, plus un peu pour le plan de travail » */
const EXTRA = /[,(]? *(?:et un peu )?\b(?:plus|\+)\b.*$/iu;

/**
 * The row of an ingredient; null unless every word of its name is known. « Riz cuit », « amandes
 * moulues », « oignons verts », « sucre ou miel »: a word that is not may change what it is worth.
 */
function rowOf<Kind>(entries: readonly Entry<Kind>[], name: string): Kind | null {
  const all = wordsOf(name.replace(EXTRA, ''));
  const words = all.slice(all.findIndex((word) => !isLeadingAdjective(word))).map(stem);
  const known = entries.find((entry) => entry.words.every((word, at) => word === words[at]));
  return known !== undefined &&
    words.slice(known.words.length).every((word) => known.then.has(word))
    ? known.row
    : null;
}

/** Grams in one cup of an ingredient; null when they are not known for certain. */
export function cupWeight(name: string): number | null {
  return rowOf(WEIGHT_ENTRIES, name)?.grams ?? null;
}

function isLiquid(name: string): boolean {
  return rowOf(LIQUID_ENTRIES, name) !== null;
}
