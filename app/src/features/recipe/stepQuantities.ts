import { scaleQuantity } from './quantity';
import {
  matchAt,
  readAmount,
  readMetricUnit,
  readWord,
  skipOf,
  skipSpaces,
  withPlainSpaces,
} from './reading';
import { fold, isLeadingAdjective, stem, stems, wordsOf, SPOONS } from './words';

/** A range of the text of a step, and what is shown in its place; added there when it is empty. */
export type StepEdit = { start: number; end: number; text: string };

/**
 * The amounts of ingredients a step cites, multiplied (RG-108, design D4): asked for by a verb or
 * a list, followed by the name of one of `names`, in a sentence that gives no rate. Anything else
 * is left as written: an amount untouched is better than a wrong one.
 */
export function stepEdits(text: string, names: readonly string[], factor: number): StepEdit[] {
  const heads = names.map(headOf).filter((head) => head.length > 0);
  if (factor === 1 || heads.length === 0) {
    return [];
  }
  const plain = withPlainSpaces(text);
  return sentencesOf(plain).flatMap(({ start: from, end: to }) => {
    const tokens = tokensOf(plain, from, to);
    if (isRate(plain, from, to, tokens)) {
      return [];
    }
    return citedQuantities(plain, from, tokens, heads).flatMap(({ start, end }) => {
      const { text: shown, scaled } = scaleQuantity(plain.slice(start, end), factor);
      return scaled ? [{ start, end, text: shown }] : [];
    });
  });
}

/** A range of the text. */
type Range = { start: number; end: number };

/** A point before a small letter ends nothing: « c. à soupe »; nor the one of « env. 10 cl ». */
const SENTENCE_END = /[!?\n]|(?<!\benv)\.(?= *(?:$|\n)| +[^\p{Ll}\s])/gu;

function sentencesOf(text: string): Range[] {
  const sentences: Range[] = [];
  let start = 0;
  for (const { index } of text.matchAll(SENTENCE_END)) {
    sentences.push({ start, end: index });
    start = index + 1;
  }
  return [...sentences, { start, end: text.length }];
}

type WordToken = {
  kind: 'word';
  word: string;
  start: number;
  end: number;
  /** « râpé », told from « râpe » by the accent alone. */
  participle: boolean;
};
type AmountToken = {
  kind: 'amount';
  start: number;
  /** Where it ends, its unit included. */
  end: number;
  /** Where its number, or its range, ends. */
  numberEnd: number;
  /** « un » or « une »: an article as often as a number, « une gousse d'ail » to rub the dish. */
  article: boolean;
  /** A part of another word or number: « T45 », « vingt-deux », « 1 - 3 œufs… » at the start. */
  attached: boolean;
};
type Token = WordToken | AmountToken;

const WORD_OR_FIGURES = /[\p{L}\p{M}]+|\p{N}+/gu;

/** The words and the amounts of a sentence, in order. « environ » says nothing here. */
function tokensOf(text: string, from: number, to: number): Token[] {
  const tokens: Token[] = [];
  let readTo = from;
  for (const { 0: token, index } of text.slice(from, to).matchAll(WORD_OR_FIGURES)) {
    const start = from + index;
    if (start < readTo) {
      // Inside the amount just read.
      continue;
    }
    const amount = readAmount(text, start);
    if (amount === null) {
      readTo = start + token.length;
      const word = fold(token);
      if (word !== 'environ' && word !== 'env') {
        const participle = /ée?s?$/iu.test(token.normalize('NFC'));
        tokens.push({ kind: 'word', word, start, end: readTo, participle });
      }
      continue;
    }
    // « 1/4 de tasse »
    const beforeUnit = amount.low < 1 ? skipOf(text, amount.end) : amount.end;
    readTo = endOfUnit(text, beforeUnit) ?? amount.end;
    tokens.push({
      kind: 'amount',
      start,
      end: readTo,
      numberEnd: amount.end,
      article: /^une?$/i.test(token),
      attached:
        /\p{L}[-–]?$/u.test(text.slice(Math.max(start - 2, 0), start)) ||
        (start === 0 && /^ +[-–]/.test(amount.separator)),
    });
  }
  return tokens;
}

/** Every amount of a text, whatever it is of. */
export function amountsIn(text: string): AmountToken[] {
  return tokensOf(text, 0, text.length).flatMap((token) =>
    token.kind === 'amount' ? [token] : [],
  );
}

/** Those of these names that a text gives here, « de » before them or not. */
export function namedAt(text: string, at: number, names: readonly string[]): string[] {
  return names.filter((name) => {
    const head = headOf(name);
    return head.length > 0 && isNamed(text, skipOf(text, at), [head]);
  });
}

/** An amount for each, or for how many: « 20 g par personne », « 2 œufs chacun ». */
const RATE_WORDS: ReadonlySet<string> = new Set([
  ...['par', 'chaque', 'chacun', 'chacune', 'personne', 'personnes', 'pers', 'convive', 'convives'],
  // « rouler en boule, recommencer »
  ...['recommencer', 'recommencez', 'recommence', 'renouveler', 'renouvelez', 'renouvelle'],
  ...['repeter', 'repetez', 'repete'],
]);

const RATE_PHRASE = / (?:a la fois|au (?:litre|kilo|kilogramme|kg|l)) /;

/**
 * Whether a sentence gives an amount for something else than the whole recipe. It is read whole, as
 * what makes a rate stands before or after: « Dans chaque bol, verser… », « 10 min / 100 g ».
 */
function isRate(text: string, from: number, to: number, tokens: readonly Token[]): boolean {
  let readTo = from;
  let words = ' ';
  for (const [at, token] of tokens.entries()) {
    const before = tokens[at - 1];
    if (text.slice(readTo, token.start).includes('/')) {
      return true;
    }
    readTo = token.end;
    if (token.kind === 'word') {
      if (RATE_WORDS.has(token.word)) {
        return true;
      }
      words += `${token.word} `;
    } else if (before?.kind === 'word') {
      // « 20 minutes pour 500 g », « 1 carotte sur 2 »; but « sur une plaque ».
      if (before.word === 'pour' || (before.word === 'sur' && !token.article)) {
        return true;
      }
    }
  }
  return text.slice(readTo, to).includes('/') || RATE_PHRASE.test(words);
}

/**
 * The quantities of ingredients a sentence asks for: each is followed by a name, and governed by a
 * verb that takes the ingredients of the recipe (« ajouter »), or on a list of ingredients.
 */
function citedQuantities(
  text: string,
  from: number,
  tokens: readonly Token[],
  heads: readonly string[][],
): Range[] {
  const cited: Range[] = [];
  let asked = startsList(text, from, tokens);
  // The last amount, when no ingredient followed it: « 200 g + 50 g de farine » has two for one.
  let pending = false;
  for (const [at, token] of tokens.entries()) {
    if (token.kind === 'word') {
      asked = asks(tokens, at) ?? asked;
      pending &&= JOINS.has(token.word);
      continue;
    }
    const before = tokens[at - 1];
    const end = endOfCited(text, token, heads);
    // « saupoudrer de 20 g de sucre » is asked for all the same.
    const isGiven = asks(tokens, at - 2) === true;
    if (before?.kind === 'word' && isBeforePiece(before.word) && !isGiven) {
      // And what goes with it: « boulettes de 30 g de viande et 5 g d'oignon ».
      asked = false;
    }
    // « couper en 4 » is a division.
    const divides = before?.kind === 'word' && before.word === 'en';
    const isLeft = pending || divides || token.article || token.attached;
    if (end !== null && asked && !isLeft) {
      cited.push({ start: token.start, end });
    }
    pending = end === null && !token.article;
  }
  return cited;
}

/** Between two numbers of one amount: « 20 et 30 g ». */
const JOINS: ReadonlySet<string> = new Set(['et', 'ou', 'a', 'plus']);

/** « boulettes de 30 g », « boule 30 g »: the size of a piece. */
function isBeforePiece(word: string): boolean {
  return word === 'de' || word === 'd' || PIECES.has(stem(word));
}

/**
 * Whether a sentence is a list of ingredients from its first word: it starts with an amount, after
 * a bullet or an emoji at most, with a heading (« Pâte : 200 g ») or with a place (« Dans un bol »).
 */
function startsList(text: string, from: number, tokens: readonly Token[]): boolean {
  const first = tokens[0];
  if (first === undefined || first.kind === 'amount' || first.word === 'dans') {
    return first !== undefined;
  }
  const amount = tokens.find((token) => token.kind === 'amount');
  return amount !== undefined && /:[^\p{L}\p{N}]*$/u.test(text.slice(from, amount.start));
}

/**
 * The verbs that take the ingredients of a recipe, in the forms a step uses. A closed list:
 * « former », « déposer » or « compter » speak of one piece as often as of the whole.
 */
export const ASKING = new RegExp(
  `^(?:(?:${[
    ...['ajout', 'rajout', 'vers', 'melang', 'incorpor', 'fouett', 'cass', 'separ', 'mont', 'mix'],
    ...['eminc', 'hach', 'coup', 'taill', 'epluch', 'pel', 'rap', 'press', 'ecras', 'rinc', 'lav'],
    ...['dor', 'poel', 'grill', 'chauff', 'beurr', 'huil', 'egoutt', 'infus', 'deglac', 'mouill'],
    ...[
      'sal',
      'sucr',
      'poivr',
      'assaisonn',
      'saupoudr',
      'parsem',
      'arros',
      'napp',
      'delay',
      'dilu',
    ],
    ...['prepar', 'rassembl', 'tamis', 'travaill', 'combin', 'utilis', 'reserv', 'gard', 'conserv'],
  ].join('|')})(?:er|ez|e|es|e?ons|e?ant)|(?:${[...['garn', 'sais', 'rot', 'petr']].join(
    '|',
  )})(?:ir|is|it|issez|issons|issant)|(?:re)?(?:mettre|mettez|mettons|mettant|mets|met)|${[
    ...['battre', 'battez', 'battant', 'bats', 'bat', 'fondre', 'faire', 'faites', 'fais', 'fait'],
    ...['faisant', 'revenir', 'cuire', 'cuisez', 'cuis', 'bouillir', 'dissoudre', 'prendre'],
    ...['prenez', 'prends', 'prend'],
  ].join('|')})$`,
);

/** What stands before a noun, so that « avec le mélange » and « de beurre » are no verbs. */
const BEFORE_NOUN: ReadonlySet<string> = new Set([
  ...['le', 'la', 'les', 'l', 'ce', 'cette', 'ces', 'du', 'des', 'de', 'd', 'au', 'aux', 'en'],
  ...['avec', 'sans', 'son', 'sa', 'ses', 'ton', 'ta', 'tes', 'votre', 'vos', 'chaque', 'comme'],
]);

/** Verbs, by their ending or their first letters, that end what the one before them asked for. */
const NOT_ASKING =
  /^(?:form|faconn|roul|pes(?:er|ez|e|es)$|prelev|depos|pos(?:er|ez|e|es)$|compt|prevo|divis|partag|repart|etal|serv|laiss|etape|phase)|(?:er|ir|ez)$/;

/** Nouns that end as a verb does. */
export const NOUNS: ReadonlySet<string> = new Set([
  ...['saladier', 'papier', 'sucrier', 'cuillere', 'premier', 'dernier', 'entier', 'leger', 'amer'],
  ...['hiver', 'panier', 'laurier', 'gesier', 'collier', 'beurrier', 'plaisir', 'loisir'],
]);

/** Whether what follows this word is asked for; null for one that says nothing of it. */
function asks(tokens: readonly Token[], at: number): boolean | null {
  const token = tokens[at];
  if (token?.kind !== 'word' || token.participle || NOUNS.has(token.word)) {
    return null;
  }
  const before = tokens[at - 1];
  // « beurre », « mélange », « poêle »: a verb or a noun.
  const isNoun = before?.kind === 'amount' ? before.article : BEFORE_NOUN.has(before?.word ?? '');
  if (/es?$/.test(token.word) && !token.word.endsWith('re') && isNoun) {
    return null;
  }
  if (/(?:beurre|sucre|poivre)$/.test(token.word) && isNoun) {
    return null;
  }
  if (ASKING.test(token.word)) {
    return true;
  }
  return NOT_ASKING.test(token.word) ? false : null;
}

export const SPOON_KINDS = stems('soupe', 'café', 'thé', 'dessert', 's', 'c');

/** The units a step counts an ingredient in. « couches » or « côtés » are not amounts of it. */
export const COUNTED_UNITS = stems(
  ...['gousse', 'feuille', 'brin', 'branche', 'tige', 'tête', 'bouquet', 'botte', 'bâton'],
  ...['boîte', 'sachet', 'pot', 'paquet', 'brique', 'cube', 'tranche', 'filet'],
  ...['verre', 'tasse', 'bol', 'louche', 'poignée', 'pincée', 'noix', 'goutte'],
  ...['oz', 'once', 'lb'],
);

const DOTS_AND_SPACES = /[. ]*/y;

/** Where the unit after a number ends; null without one. */
function endOfUnit(text: string, at: number): number | null {
  const metric = readMetricUnit(text, at);
  if (metric !== null) {
    return metric.end;
  }
  const word = readWord(text, skipSpaces(text, at));
  if (word === null) {
    return null;
  }
  if (word.word === 'fl') {
    const ounce = readWord(
      text,
      word.end + (matchAt(DOTS_AND_SPACES, text, word.end)?.[0].length ?? 0),
    );
    return ounce?.word === 'oz' ? ounce.end : null;
  }
  if (word.word === 'oz' || stem(word.word) === 'once') {
    const next = readWord(text, skipSpaces(text, word.end));
    return next !== null && stem(next.word) === 'liquide' ? next.end : word.end;
  }
  if (!SPOONS.has(stem(word.word))) {
    return COUNTED_UNITS.has(stem(word.word)) ? word.end : null;
  }
  // « c. à soupe », « c.à.s. »
  const next = (from: number) =>
    readWord(text, from + (matchAt(DOTS_AND_SPACES, text, from)?.[0].length ?? 0));
  const link = next(word.end);
  const kind = link?.word === 'a' ? next(link.end) : null;
  if (kind === null || !SPOON_KINDS.has(stem(kind.word))) {
    return word.end;
  }
  return text[kind.end] === '.' ? kind.end + 1 : kind.end;
}

/** What a name may start with and that says nothing alone: « feuilles de brick », « tranches ». */
export const PIECES: ReadonlySet<string> = new Set([
  ...[...COUNTED_UNITS].filter((unit) => unit !== stem('noix')),
  ...stems('boule', 'morceau', 'rondelle', 'lamelle', 'plaque', 'bloc', 'carré', 'bande', 'part'),
  ...stems('barquette', 'bouteille', 'bocal', 'rouleau', 'disque', 'portion', 'couche'),
]);

/**
 * The words a name is recognised by: its first noun, with the adjectives before it, so that
 * « 4 petits bols » is not an amount of « petits pois ». A container or a piece takes what it holds
 * too: « 2 feuilles de papier » are not « feuilles de brick ». Empty when it says nothing.
 */
function headOf(name: string): string[] {
  const words = wordsOf(name);
  const noun = words.findIndex((word) => !isLeadingAdjective(word));
  const head = words.slice(0, noun + 1).map(stem);
  if (!PIECES.has(head.at(-1) ?? '')) {
    return head;
  }
  const after = words.slice(noun + 1);
  const of = after.findIndex((word) => word === 'de' || word === 'd');
  const held = after[of + 1];
  return held === undefined ? [] : [...head, stem(held)];
}

/** Where a quantity ends, its unit included; null when no ingredient is named after it. */
function endOfCited(
  text: string,
  { numberEnd, end }: AmountToken,
  heads: readonly string[][],
): number | null {
  // Before its unit: « 2 filets » of the « filets de poulet ».
  if (isNamed(text, numberEnd, heads)) {
    return numberEnd;
  }
  // Without a unit, « de » makes it a share, not an amount: « 1/4 de farine ».
  return end !== numberEnd && isNamed(text, skipOf(text, end), heads) ? end : null;
}

/** « 3 gros œufs » are « œufs », unless the name itself starts with the adjective. */
function afterAdjectives(text: string, at: number, first: string): number {
  let end = at;
  for (;;) {
    const word = readWord(text, skipSpaces(text, end));
    if (word === null || !isLeadingAdjective(word.word) || stem(word.word) === first) {
      return end;
    }
    end = word.end;
  }
}

/** Whether one of these names is found here, « de » between its words skipped. */
function isNamed(text: string, at: number, heads: readonly string[][]): boolean {
  return heads.some((head) => {
    let end = afterAdjectives(text, at, head[0] ?? '');
    const found = head.every((part, index) => {
      const word = readWord(text, skipSpaces(text, index === 0 ? end : skipOf(text, end)));
      end = word?.end ?? end;
      return word !== null && stem(word.word) === part;
    });
    // « 1 noix de beurre » is not an amount of « noix ».
    const isUnit = COUNTED_UNITS.has(head.at(-1) ?? '') && skipOf(text, end) !== end;
    return found && !isUnit;
  });
}
