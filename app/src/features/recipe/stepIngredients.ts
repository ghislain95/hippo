import { isNumberWord, readMetricUnit } from './reading';
import { ASKING, COUNTED_UNITS, NOUNS, PIECES, SPOON_KINDS } from './stepQuantities';
import { fold, SPOONS, stem, stems } from './words';

/**
 * The ingredients a step names for certain, in the order of the recipe (RG-150, fiche-step-by-step
 * design D3), those without quantity left out: what is recalled is the quantity. A name counts where
 * enough of it is given (`nameOf`), where the words before it say that it is the thing itself
 * (`startsHere`), and where the ones after it do not make it another (`endsHere`). What is accepted is
 * in closed lists: an ingredient forgotten is better than a quantity recalled wrongly.
 */
export function ingredientsOf<T extends { name: string; quantity: string | null }>(
  step: string,
  ingredients: readonly T[],
): T[] {
  const words = tokensOf(step);
  const names = ingredients.map(({ name }) => nameOf(name));
  const named = new Set<number>();
  /** Where the last name found for certain ends: what follows « et » depends on it. */
  let last = -1;
  let at = 0;
  while (at < words.length) {
    const found = longestAt(words, at, names);
    if (found === null) {
      at += 1;
      continue;
    }
    if (startsHere(words, at, last) && endsHere(words, found.end)) {
      last = found.end;
      if (found.index !== null) {
        named.add(found.index);
      }
    }
    // Its words are taken, sure or not: « olive » is no ingredient inside « huile d'olive ».
    at = found.end;
  }
  return ingredients.filter(({ quantity }, index) => named.has(index) && isGiven(quantity));
}

function isGiven(quantity: string | null): boolean {
  return quantity !== null && quantity.trim() !== '';
}

type Token = {
  /** Folded, as the closed lists are. */
  word: string;
  /** What two words are compared by. */
  key: string;
  /**
   * What stands between it and the word before: spaces or an apostrophe, a hyphen, a number, or a
   * sign that parts them.
   */
  link: 'space' | 'hyphen' | 'number' | 'apart';
  /** Whether a sentence starts with it. */
  opens: boolean;
};

const WORD = /[\p{L}\p{M}]+/gu;
const NUMBER = /\p{N}+(?:[.,/⁄]\p{N}+)?/gu;

function tokensOf(text: string): Token[] {
  const tokens: Token[] = [];
  let end = 0;
  for (const { 0: word, index } of text.matchAll(WORD)) {
    const signs = text.slice(end, index).replace(NUMBER, '#');
    const isFirst = tokens.length === 0;
    tokens.push({
      word: fold(word),
      key: keyOf(word),
      link: isFirst ? 'apart' : linkOf(signs),
      opens: isFirst || /[.!?…;\n]/.test(signs),
    });
    end = index + word.length;
  }
  return tokens;
}

/** What stands between two words, each number in it written « # ». */
function linkOf(signs: string): Token['link'] {
  if (/^[-‐‑]$/.test(signs)) {
    return 'hyphen';
  }
  if (!/^[^\S\n]*['’]?[^\S\n]*$/.test(signs.replaceAll('#', ''))) {
    return 'apart';
  }
  return signs.includes('#') ? 'number' : 'space';
}

/** A word without its plural nor its accents, but « pâté » is no « pâte », nor « pâtes » a dough. */
function keyOf(word: string): string {
  const folded = fold(word);
  if (folded === 'pates' && !/é/iu.test(word.normalize('NFC'))) {
    return folded;
  }
  return /é(?:e?s?)$/iu.test(word.normalize('NFC')) ? `${stem(word)}é` : stem(word);
}

const isOf = (token: Token | undefined): boolean => token?.word === 'de' || token?.word === 'd';

const LINKS: ReadonlySet<string> = new Set(['et', 'ou', 'puis', 'plus']);

/** What announces the thing itself. */
const DETERMINERS: ReadonlySet<string> = new Set([
  ...['le', 'la', 'les', 'l', 'un', 'une', 'du', 'des', 'ce', 'cet', 'cette', 'ces'],
  ...['mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'son', 'sa', 'ses', 'notre', 'nos', 'votre', 'vos'],
  ...['leur', 'leurs', 'chaque', 'quelques', 'tout', 'toute', 'tous', 'toutes'],
]);

const isDeterminer = (word: string): boolean => DETERMINERS.has(word) || isNumberWord(word);

// --- How much of a name a step must give ------------------------------------

const keysOf = (...words: string[]): ReadonlySet<string> => new Set(words.map(keyOf));

/**
 * The words that name one ingredient and can be nothing else in a step: no preparation (« crème »,
 * « jus »), no dish (« curry »), no family (« fromage », « champignons »), no form (« noix »,
 * « feuille »), nor a word of another sense (« moule », « maïs » read as « mais »). Any other word is a
 * doubt: a word missing here is an ingredient forgotten, a word too many a quantity recalled wrongly.
 */
const INGREDIENTS = keysOf(
  // Dry goods
  ...['riz', 'pâtes', 'spaghetti', 'penne', 'tagliatelle', 'linguine', 'macaroni', 'coquillette'],
  ...['vermicelle', 'nouille', 'gnocchi', 'quinoa', 'boulgour', 'épeautre', 'sarrasin', 'millet'],
  ...['maïzena', 'tapioca', 'chapelure', 'gélatine', 'lentille', 'cassonade', 'vergeoise'],
  ...['chocolat', 'cacao', 'vanille', 'eau', 'poivre', 'huile', 'vinaigre', 'moutarde', 'sel'],
  ...['sucre', 'miel', 'levure', 'bicarbonate', 'farine', 'fécule', 'semoule'],
  // Eggs, milk and what has a name of its own among the cheeses
  ...['œuf', 'lait', 'beurre', 'margarine', 'saindoux', 'yaourt', 'mascarpone', 'ricotta'],
  ...['parmesan', 'pecorino', 'gruyère', 'emmental', 'comté', 'beaufort', 'cheddar', 'feta'],
  ...['mozzarella', 'burrata', 'halloumi', 'roquefort', 'gorgonzola', 'reblochon', 'camembert'],
  // Vegetables
  ...['oignon', 'ail', 'échalote', 'poireau', 'carotte', 'navet', 'panais', 'betterave', 'radis'],
  ...['tomate', 'courgette', 'aubergine', 'poivron', 'concombre', 'potiron', 'potimarron'],
  ...['butternut', 'épinard', 'brocoli', 'fenouil', 'céleri', 'endive', 'laitue', 'roquette'],
  ...['cresson', 'blette', 'artichaut', 'asperge', 'haricot', 'fève', 'avocat', 'olive', 'câpre'],
  ...['cornichon', 'cèpe', 'girolle', 'morille', 'pleurote', 'shiitake', 'gingembre', 'piment'],
  // Fruits
  ...['citron', 'orange', 'clémentine', 'mandarine', 'pamplemousse', 'banane', 'poire', 'pêche'],
  ...['abricot', 'prune', 'pruneau', 'cerise', 'fraise', 'framboise', 'myrtille', 'groseille'],
  ...['raisin', 'figue', 'datte', 'mangue', 'ananas', 'kiwi', 'melon', 'pastèque', 'rhubarbe'],
  ...['amande', 'pistache', 'cacahuète', 'châtaigne'],
  // Herbs and spices
  ...['persil', 'basilic', 'coriandre', 'menthe', 'ciboulette', 'thym', 'romarin', 'laurier'],
  ...['estragon', 'aneth', 'origan', 'sauge', 'cerfeuil', 'citronnelle', 'cumin', 'paprika'],
  ...['curcuma', 'cannelle', 'muscade', 'safran', 'cardamome', 'badiane', 'sésame', 'pavot'],
  // Meat and fish
  ...['poulet', 'dinde', 'canard', 'lapin', 'bœuf', 'veau', 'porc', 'agneau', 'jambon', 'lardon'],
  ...['bacon', 'pancetta', 'chorizo', 'saucisse', 'merguez', 'tofu', 'saumon', 'thon', 'truite'],
  ...['cabillaud', 'sardine', 'anchois', 'maquereau', 'crevette', 'calamar', 'crabe', 'homard'],
  // Drinks
  ...['vin', 'bière', 'cidre', 'rhum', 'cognac', 'porto'],
);

/** Those whose « de » says only which one it is: « l'huile » is the « huile d'olive » of the list. */
const SAME_WITH_OF = keysOf(
  ...['huile', 'vinaigre', 'moutarde', 'sel', 'piment', 'sucre', 'miel', 'levure', 'bicarbonate'],
  ...['farine', 'fécule', 'semoule'],
);

/** The words that make the one before another thing than the one steps call by it: « sucre vanillé ». */
const ANOTHER_KIND = keysOf('vanillé', 'glace', 'perlé', 'friture');

/** The words of a name, « de » left out, and how many of them a step must give; 0 when none do. */
type Name = { keys: string[]; needed: number };

/**
 * The first word of a name is enough when it is in `INGREDIENTS`, unless « de », « à », a hyphen or
 * `ANOTHER_KIND` makes it another thing: « beurre de cacahuète ». Any other name must be given whole, and is never
 * recalled when it is one word: « la crème » may be the one being made.
 */
function nameOf(name: string): Name {
  const words = tokensOf(name);
  const keys = words.filter((token) => !isOf(token)).map(({ key }) => key);
  const [first, next] = words;
  if (first === undefined || isDeterminer(first.word)) {
    return { keys, needed: 0 };
  }
  const isAnother =
    next?.link === 'hyphen' ||
    ANOTHER_KIND.has(keys[1] ?? '') ||
    ['a', 'au', 'aux'].includes(next?.word ?? '') ||
    (isOf(next) && !SAME_WITH_OF.has(first.key));
  if (INGREDIENTS.has(first.key) && !isAnother) {
    return { keys, needed: 1 };
  }
  return { keys, needed: keys.length === 1 ? 0 : keys.length };
}

/** How far a name is given from this word: how many of its words, and where the step goes on. */
function givenAt(
  words: readonly Token[],
  at: number,
  { keys }: Name,
): { count: number; end: number } {
  let count = 0;
  let end = at;
  for (const key of keys) {
    const of = count > 0 && isOf(words[end]) && touches(words[end]) ? 1 : 0;
    const word = words[end + of];
    if (word?.key !== key || (count > 0 && !touches(word))) {
      break;
    }
    count += 1;
    end += of + 1;
  }
  return { count, end };
}

const touches = (token: Token | undefined): boolean =>
  token?.link === 'space' || token?.link === 'hyphen';

/**
 * The longest name given at this word, and the ingredient it is the name of; no ingredient when
 * several may be. Null without a name here.
 */
function longestAt(
  words: readonly Token[],
  at: number,
  names: readonly Name[],
): { index: number | null; end: number } | null {
  const given = names
    .map((name, index) => ({ ...givenAt(words, at, name), ...name, index }))
    .filter(({ count, needed }) => needed > 0 && count >= needed);
  const count = Math.max(0, ...given.map((name) => name.count));
  const longest = given.filter((name) => name.count === count);
  const [first] = longest;
  if (first === undefined) {
    return null;
  }
  // « sucre » is the name of the sugar, not the beginning of « sucre glace ».
  const whole = longest.filter(({ keys }) => keys.length === count).map(({ index }) => index);
  const said = first.keys.slice(0, count);
  const holding = names.flatMap(({ keys }, index) =>
    said.every((key) => keys.includes(key)) ? [index] : [],
  );
  const [only = null, other] = whole.length > 0 ? whole : holding;
  return { index: other === undefined ? only : null, end: first.end };
}

// --- What stands before a name ----------------------------------------------

/** The ingredients that are verbs too: « Beurre et farine le moule », « sucre légèrement ». */
const VERBS_TOO = stems('beurre', 'farine', 'sucre', 'huile', 'poivre', 'vinaigre');

function startsHere(words: readonly Token[], at: number, last: number): boolean {
  const word = words[at];
  if (word === undefined || word.link === 'hyphen' || isLeftOut(words, at)) {
    return false;
  }
  // « tous les 3 », « de la »
  let start = at;
  while (words[start]?.link !== 'apart' && isDeterminer(words[start - 1]?.word ?? '')) {
    start -= 1;
  }
  const isBare = start === at && word.link !== 'number';
  const isNoun = !isBare || !VERBS_TOO.has(word.key) || isListed(words, at);
  const before = words[start]?.link === 'apart' ? undefined : words[start - 1];
  if (before === undefined) {
    return isNoun;
  }
  if (isOf(before)) {
    // « 1/4 de farine », « la moitié de la farine ». « Un peu d'eau » is any water.
    const isShare = before.link === 'apart' || before.link === 'number';
    return word.key !== 'eau' && (isShare || governs(words, start - 2, word, last));
  }
  if (isBare) {
    return LINKS.has(before.word)
      ? isNoun
      : before.word === 'avec' || isMeasure(before.word) || isInfinitive(before.word);
  }
  const isSome = words.slice(start, at).some((one) => one.word === 'du' || one.word === 'des');
  // « à la vanille »
  return before.word !== 'a' && (!isSome || governs(words, start - 1, word, last));
}

/**
 * Whether the sentence asks for things by an infinitive or « -ez » before this word: « mélanger œufs,
 * sucre et farine ». Not by « laisse reposer, sucre », nor by « avant de servir, sucre ».
 */
function isListed(words: readonly Token[], at: number): boolean {
  for (let index = at; index > 0 && words[index]?.opens === false; index -= 1) {
    const [verb, before] = [words[index - 1], words[index - 2]];
    const isAsked = verb?.link === 'apart' || LINKS.has(before?.word ?? '');
    if (isAsked && isInfinitive(verb?.word ?? '')) {
      return true;
    }
  }
  return false;
}

/** The words after which « du », « de la » or « des » is some of the thing, not what comes of it. */
const BEFORE_SOME: ReadonlySet<string> = new Set([
  ...['avec', 'dans', 'sur', 'puis', 'ensuite', 'alors', 'aussi', 'enfin'],
]);

/** The verbs that take an ingredient with « de », by their first letters: « saupoudrer de sucre ». */
const WITH_OF =
  /^(?:saupoudr|parsem|arros|napp|garni(?!tur)|(?:re)?couvr(?:ir|ez|e|ant)|(?:re)?couverte?s?$|badigeonn|enrob|tartin|rempl|farci(?!ssur)|fourr(?!ag)|decor|assaisonn(?!em)|mouill|imbib|accompagn(?!em))/;

/** Whether the word before « de » or « des » leaves the thing named: a verb, a part, a measure. */
function governs(words: readonly Token[], at: number, name: Token, last: number): boolean {
  const governor = words[at];
  if (governor === undefined) {
    return true;
  }
  const { word } = governor;
  if (word === 'et' || word === 'ou') {
    // « ajouter des oignons émincés et des carottes »; not « le jus du poulet et des oignons ».
    let end = at;
    while (STATES.test(words[end - 1]?.word ?? '')) {
      end -= 1;
    }
    return last === end;
  }
  // « Ajoute des œufs », not « le mélange des œufs ».
  const isImperative =
    ASKING.test(word) &&
    !VERBS_TOO.has(governor.key) &&
    (governor.link === 'apart' || LINKS.has(words[at - 1]?.word ?? ''));
  return (
    BEFORE_SOME.has(word) ||
    WITH_OF.test(word) ||
    isInfinitive(word) ||
    isImperative ||
    isPartOf(governor, name)
  );
}

/** What is a part of the thing, or a measure of it. Neither « bouillon », « fond » nor « cuisson ». */
const PARTS = stems(
  ...['moitié', 'reste', 'restant', 'tiers', 'quart', 'partie', 'quantité', 'peu', 'beaucoup'],
  ...['dé', 'quartier', 'lit', 'nuage', 'trait', 'dose'],
);

const FRUITS = stems('citron', 'orange', 'clémentine', 'mandarine', 'pamplemousse', 'lime');

/** The parts of a few things only: the juice of a lemon is in the lemon, the one of a chicken not. */
const PARTS_OF_FEW: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  [stem('jus'), FRUITS],
  ['zeste', FRUITS],
  ['blanc', stems('œuf')],
  ['jaune', stems('œuf')],
  ['filet', stems('huile', 'vinaigre', 'citron', 'miel', 'sirop')],
  [stem('noix'), stems('beurre', 'margarine')],
]);

function isPartOf({ word }: Token, name: Token): boolean {
  const part = stem(word);
  const few = PARTS_OF_FEW.get(part);
  return few === undefined ? isMeasure(word) || PARTS.has(part) : few.has(name.key);
}

/** « 200 g farine », « 2 c. à soupe de lait », « une gousse d'ail ». */
function isMeasure(word: string): boolean {
  const key = stem(word);
  return (
    readMetricUnit(word, 0) !== null ||
    [SPOONS, SPOON_KINDS, COUNTED_UNITS, PIECES].some((measures) => measures.has(key))
  );
}

/** « ajouter farine et sucre », « ajoutez des œufs ». */
function isInfinitive(word: string): boolean {
  return (
    /(?:er|ez|ir)$|^(?:re)?(?:mettre|battre|fondre|cuire|faire)$/.test(word) && !NOUNS.has(word)
  );
}

/** The verbs that put the water of the list in what is made. Any other water is what things cook in. */
const ADDING = /^(?:ajout|vers(?:er|ez|e)$|incorpor|melang|mouill|delay|dilu|petri|fouett|batt)/;

/** Whether the clause does without it, « sans ajouter le beurre », or makes it: « obtenir une farine ». */
function isLeftOut(words: readonly Token[], at: number): boolean {
  const isWater = words[at]?.key === 'eau';
  const without = ['sans', 'pas', 'obtenir', ...(isWater ? ['dans', 'sous'] : [])];
  for (let index = at; index > 0 && words[index]?.link !== 'apart'; index -= 1) {
    if (without.includes(words[index - 1]?.word ?? '')) {
      return true;
    }
  }
  return isWater && !isAdded(words, at);
}

/** Whether its sentence adds it: « Ajouter la farine, l'eau et le sel. » */
function isAdded(words: readonly Token[], at: number): boolean {
  for (let index = at; index > 0 && words[index]?.opens !== true; index -= 1) {
    if (ADDING.test(words[index - 1]?.word ?? '')) {
      return true;
    }
  }
  return false;
}

// --- What stands after a name -----------------------------------------------

/** What may stand right after a name and leaves it what it is: the sentence goes on. */
const AFTER: ReadonlySet<string> = new Set([
  ...['et', 'ou', 'puis', 'ensuite', 'avec', 'sans', 'dans', 'sur', 'sous', 'pour', 'par'],
  ...['hors', 'pendant', 'jusqu', 'avant', 'apres', 'afin', 'quand', 'si', 's', 'qui'],
  ...['que', 'tout', 'tous', 'toutes', 'bien', 'tres', 'encore', 'petit', 'peu', 'ensemble'],
  ...['est', 'sont', 'soit', 'soient', 'al'],
]);

/** What a step did to an ingredient, folded. Not « vanillé », « salé », « fumé » nor « concentré ». */
const STATES = new RegExp(
  `^(?:${[
    ...['fondu', 'ramolli', 'mou', 'molle', 'battu', 'cuit', 'froid', 'refroidi', 'chaud', 'tiede'],
    ...['bouillant', 'fremissant', 'entier', 'entiere', 'restant', 'tamise', 'emince', 'hache'],
    ...['rape', 'pele', 'coupe', 'epluche', 'egoutte', 'rince', 'lave', 'ecrase', 'presse'],
    ...['melange', 'reserve', 'prepare', 'concasse', 'dore', 'grille', 'cisele', 'taille', 'mixe'],
  ].join('|')})e?s?$`,
);

/** What happens to it: « laisser le riz gonfler ». Not « pâtissier », « fermier ». */
const HAPPENS = new RegExp(
  `^(?:${[
    ...['cuire', 'fondre', 'prendre', 'reduire', 'gonfler', 'reposer', 'dorer', 'revenir'],
    ...['refroidir', 'tiedir', 'mijoter', 'infuser', 'mariner', 'bouillir', 'epaissir', 'lever'],
    ...['griller', 'egoutter', 'suer', 'blondir', 'ramollir', 'fremir', 'colorer', 'secher'],
  ].join('|')})$`,
);

/** After « à » alone: « à feu doux ». Not « à tartiner ». */
const TO: ReadonlySet<string> = new Set([
  ...['feu', 'part', 'couvert', 'decouvert', 'sec', 'nouveau', 'temperature', 'cote', 'point'],
  ...['ebullition', 'ce', 'cet', 'cette'],
]);

/** After « au », « à la » or « à l' », a tool or a place. Not « au beurre », « à la vanille ». */
const TO_THE: ReadonlySet<string> = new Set([
  ...['four', 'bain', 'melange', 'fouet', 'frais', 'refrigerateur', 'frigo', 'congelateur'],
  ...['mixeur', 'mixer', 'blender', 'robot', 'batteur', 'saladier', 'tamis', 'chinois', 'couteau'],
  ...['centre', 'milieu', 'fond', 'dessus', 'fur', 'moment', 'micro', 'grill', 'barbecue'],
  ...['poele', 'casserole', 'cocotte', 'plancha', 'vapeur', 'main', 'cuillere', 'fourchette'],
  ...['spatule', 'maryse', 'louche', 'passoire', 'preparation', 'fin', 'eau', 'aide'],
]);

/** After « en »: a shape, a moment. Not « en poudre », « en sauce ». */
const IN: ReadonlySet<string> = new Set([
  ...['pluie', 'neige', 'morceaux', 'cubes', 'des', 'rondelles', 'lamelles', 'tranches'],
  ...['quartiers', 'lanieres', 'batonnets', 'deux', 'trois', 'quatre', 'petits', 'fines'],
  ...['plusieurs', 'une', 'dernier', 'filet'],
]);

function endsHere(words: readonly Token[], end: number): boolean {
  const after = words[end];
  if (after === undefined || after.link !== 'space') {
    return after?.link !== 'hyphen';
  }
  const [next = '', further = ''] = [words[end + 1]?.word, words[end + 2]?.word];
  switch (after.word) {
    case 'a':
      return next === 'la' || next === 'l' ? TO_THE.has(further) : TO.has(next);
    case 'au':
      return TO_THE.has(next);
    case 'en':
      // « en remuant »
      return IN.has(next) || /ant$/.test(next);
    default:
      return (
        AFTER.has(after.word) ||
        STATES.test(after.word) ||
        HAPPENS.test(after.word) ||
        // « progressivement », « constamment »
        /(?:e|am)ment$/.test(after.word)
      );
  }
}
