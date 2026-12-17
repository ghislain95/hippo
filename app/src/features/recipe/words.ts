// The French words around a quantity: compared without accents nor plural, and made to agree.

const WORD = /[\p{L}\p{M}]+/gu;

/** A word as it is compared: lower case, without accents, « œ » in two letters. */
export function fold(word: string): string {
  return word.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/\p{M}/gu, '');
}

/** The same without a final s or x, so that « œufs » and « oeuf » compare as one word. */
export function stem(word: string): string {
  return fold(word).replace(/[sx]$/, '');
}

/** The words of a text, folded. An apostrophe, a hyphen or a figure parts two words. */
export function wordsOf(text: string): string[] {
  return (text.match(WORD) ?? []).map(fold);
}

export function stems(...words: string[]): ReadonlySet<string> {
  return new Set(words.map(stem));
}

/** The ways to write a spoon, « c. à soupe » and « cs » included. */
export const SPOONS = stems(
  ...['c', 'cs', 'cc', 'cas', 'cac', 'cuil', 'cuill', 'cuillère', 'cuillerée'],
);

/** The adjectives that come before their noun (« 2 petits bols »): a closed list in French. */
const LEADING_ADJECTIVES = stems(
  ...['petit', 'petite', 'grand', 'grande', 'gros', 'grosse', 'bon', 'bonne', 'beau', 'belle'],
  ...['moyen', 'moyenne', 'large', 'fin', 'fine', 'mince', 'épaisse', 'généreux', 'généreuse'],
);

/** Whether a word comes before the noun it describes: that noun is further on. */
export function isLeadingAdjective(word: string): boolean {
  return LEADING_ADJECTIVES.has(stem(word));
}

/** The adjectives read after a unit. Any other word may be a name: « 2 sachets levure ». */
const FOLLOWING_ADJECTIVES = stems(
  ...['entier', 'entière', 'plein', 'pleine', 'garni', 'garnie', 'ras', 'rase', 'bombé', 'bombée'],
  ...['haché', 'hachée', 'émincé', 'émincée', 'râpé', 'râpée', 'pelé', 'pelée', 'séché', 'séchée'],
  ...['cuit', 'cuite', 'cru', 'crue', 'mûr', 'mûre', 'épais', 'généreux'],
);

/** What never agrees: small words, and units written short. */
const UNCHANGING: ReadonlySet<string> = new Set([
  ...['de', 'd', 'a', 'au', 'aux', 'en', 'et', 'ou', 'pour', 'avec', 'sans', 'sur', 'dans'],
  ...['environ', 'bien', 'tres', 'plus', 'moins', 'maximum', 'minimum'],
  ...['g', 'kg', 'ml', 'cl', 'dl', 'l', 'lb', 'oz', 'c', 'cc', 'cs', 'cac', 'cas', 'cuil'],
  ...['tbsp', 'tsp'],
]);

/** The words with an s or an x when there is one of them too. */
const SINGULAR_IN_S: ReadonlySet<string> = new Set([
  ...['gros', 'gras', 'frais', 'epais', 'genereux', 'noix', 'os', 'dos', 'tas', 'jus', 'pois'],
  ...['anchois', 'radis', 'ananas', 'mais', 'repas', 'pers'],
]);

/** Whether a word is written in the plural: « tomates », not « noix ». */
export function isPlural(word: string): boolean {
  return singularOf(word) !== word;
}

const FIRST_WORDS = /^[\p{L}\p{M}]+(?: +[\p{L}\p{M}]+)*/u;

/**
 * The unit at the start of a text in the plural or not, with the adjectives around it: « 2 grosses
 * gousses entières ». The words after them stay: « 2 bottes persil ».
 */
export function agree(text: string, plural: boolean): string {
  const [first = ''] = FIRST_WORDS.exec(text) ?? [];
  const words = first.split(' ');
  // « pers. »
  const abbreviated = text[first.length] === '.' ? words.length - 1 : words.length;
  const agreed: string[] = [];
  let nounRead = false;
  for (const [at, word] of words.entries()) {
    const isAdjective = FOLLOWING_ADJECTIVES.has(stem(word)) || isLeadingAdjective(word);
    const ended = nounRead && !isAdjective;
    if (word === '' || at >= abbreviated || ended || UNCHANGING.has(fold(word))) {
      break;
    }
    nounRead ||= !isLeadingAdjective(word);
    agreed.push(plural ? pluralOf(word) : singularOf(word));
  }
  return [...agreed, ...words.slice(agreed.length)].join(' ') + text.slice(first.length);
}

function pluralOf(word: string): string {
  if (/[sxz]$/i.test(word)) {
    return word;
  }
  if (/al$/i.test(word)) {
    return `${word.slice(0, -1)}ux`;
  }
  return /[ae]u$|^chou$/i.test(word) ? `${word}x` : `${word}s`;
}

function singularOf(word: string): string {
  if (SINGULAR_IN_S.has(fold(word))) {
    return word;
  }
  if (/[^e]aux$/i.test(word)) {
    return `${word.slice(0, -2)}l`;
  }
  return word.replace(/[sx]$/i, '');
}
