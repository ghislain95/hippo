// What a quantity is made of, read at one place of a text: a number or a range, a metric unit.
// Each function is given where to start and tells where it stopped, so that a step is read along.
import { fold, stem, wordsOf } from './words';

/** The text with every space of a line as a plain one, at the same places. */
export function withPlainSpaces(text: string): string {
  return text.replace(/[^\S\n]/g, ' ');
}

/** What a sticky pattern finds at this very place. */
export function matchAt(pattern: RegExp, text: string, at: number): RegExpExecArray | null {
  pattern.lastIndex = at;
  return pattern.exec(text);
}

const SPACES = / */y;

export function skipSpaces(text: string, at: number): number {
  return at + (matchAt(SPACES, text, at)?.[0].length ?? 0);
}

const WORD_HERE = /[\p{L}\p{M}]+/uy;

export type Word = { word: string; end: number };

/** The word starting here, folded. */
export function readWord(text: string, at: number): Word | null {
  const found = matchAt(WORD_HERE, text, at);
  return found === null ? null : { word: fold(found[0]), end: at + found[0].length };
}

const NUMBERS: ReadonlyMap<string, number> = new Map([
  ['un', 1],
  ['une', 1],
  ['deux', 2],
  ['trois', 3],
  ['quatre', 4],
  ['cinq', 5],
  ['six', 6],
  ['sept', 7],
  ['huit', 8],
  ['neuf', 9],
  ['dix', 10],
  ['douze', 12],
]);

/** Whether a text holds a number, in figures or in words; « un » is an article as often. */
export function holdsNumber(text: string): boolean {
  return (
    /\p{N}/u.test(text) ||
    wordsOf(text).some((word) => isNumberWord(word) && word !== 'un' && word !== 'une')
  );
}

/** Whether a text gives a weight or a volume in metric: « 250 g », « soit 240 ml ». */
export function holdsMetric(text: string): boolean {
  const plain = withPlainSpaces(text);
  return [...plain.matchAll(/\p{N}+/gu)].some(
    ({ 0: digits, index }) => readMetricUnit(plain, index + digits.length) !== null,
  );
}

export function isNumberWord(word: string): boolean {
  return NUMBERS.has(word);
}

const FRACTIONS: ReadonlyMap<string, number> = new Map([
  ['⅛', 1 / 8],
  ['¼', 1 / 4],
  ['⅓', 1 / 3],
  ['½', 1 / 2],
  ['⅔', 2 / 3],
  ['¾', 3 / 4],
]);

/** « ½ », « 1 ½ », « 1½ ». */
const FRACTION_SIGN = /(?:(\d+) ?)?([⅛¼⅓½⅔¾])/y;
/** « 1/2 », « 1 1/2 »: without its space, « 11/2 » would be one and a half. */
const FRACTION = /(?:(\d+) )?(\d+) ?[/⁄] ?(\d+)/y;
/** « 1 200 ». */
const GROUPED = /\d{1,3}(?: \d{3})+(?!\d)/y;
/** « 200 », « 1,2 », « 1.5 ». */
const DECIMAL = /\d+(?:[.,]\d+)?/y;
/** « 1.200 »: thousands in one language, decimals in another. A leading zero has one reading. */
const THOUSANDS_OR_DECIMALS = /^[1-9]\d{0,2}[.,]\d{3}$/;

type ReadNumber = { value: number; end: number; ambiguous: boolean; slashed?: boolean };

function readNumber(text: string, at: number): ReadNumber | null {
  const read = (value: number, end: number, ambiguous = false) => ({ value, end, ambiguous });
  const word = readWord(text, at);
  if (word !== null) {
    const value = NUMBERS.get(word.word);
    return value === undefined ? null : read(value, word.end);
  }
  const sign = matchAt(FRACTION_SIGN, text, at);
  if (sign !== null) {
    const [all, whole = '0', part = ''] = sign;
    return read(Number(whole) + (FRACTIONS.get(part) ?? 0), at + all.length);
  }
  const fraction = matchAt(FRACTION, text, at);
  if (fraction !== null) {
    const [all, whole = '0', top, bottom] = fraction;
    // « 4/4 » is the size of a tin, « 3/0 » nothing.
    const value = Number(top) < Number(bottom) ? Number(whole) + Number(top) / Number(bottom) : NaN;
    return { ...read(value, at + all.length), slashed: value < 1 && Number(top) > 1 };
  }
  const grouped = matchAt(GROUPED, text, at);
  if (grouped !== null) {
    return read(Number(grouped[0].replaceAll(' ', '')), at + grouped[0].length);
  }
  const decimal = matchAt(DECIMAL, text, at);
  if (decimal !== null) {
    const [digits] = decimal;
    const ambiguous = THOUSANDS_OR_DECIMALS.test(digits);
    return read(Number(digits.replace(',', '.')), at + digits.length, ambiguous);
  }
  return null;
}

/** A number, or a range of two. */
export type Amount = {
  low: number;
  high: number | null;
  /** What stands between the two, as written; empty without a second. */
  separator: string;
  end: number;
  /** It makes sense as an amount: above zero, a range in its order. */
  sound: boolean;
  /** Thousands or decimals, « 1.200 »: only its unit can tell. */
  ambiguous: boolean;
  /** « 2/3 »: two thirds, or two to three; only what follows can tell. */
  slashed: boolean;
};

const DASH = / *[-–] */y;

/** Where the second number of a range may start: after « à », « ou » or a dash. */
function endOfSeparator(text: string, at: number): number | null {
  const dash = matchAt(DASH, text, at);
  if (dash !== null) {
    return at + dash[0].length;
  }
  const word = readWord(text, skipSpaces(text, at));
  return word !== null && (word.word === 'a' || word.word === 'ou')
    ? skipSpaces(text, word.end)
    : null;
}

/** The number or the range starting here, « environ » left to the caller. */
export function readAmount(text: string, at: number): Amount | null {
  const first = readNumber(text, at);
  if (first === null) {
    return null;
  }
  const start = endOfSeparator(text, first.end);
  const second = start === null ? null : readNumber(text, start);
  if (start === null || second === null) {
    return {
      low: first.value,
      high: null,
      separator: '',
      end: first.end,
      sound: first.value > 0,
      ambiguous: first.ambiguous,
      slashed: first.slashed === true,
    };
  }
  return {
    low: first.value,
    high: second.value,
    separator: text.slice(first.end, start),
    end: second.end,
    sound: first.value > 0 && second.value > first.value,
    ambiguous: first.ambiguous || second.ambiguous,
    slashed: first.slashed === true || second.slashed === true,
  };
}

export type MetricUnit = 'g' | 'kg' | 'ml' | 'cl' | 'dl' | 'l';

const METRIC_UNITS: ReadonlyMap<string, MetricUnit> = new Map([
  ['g', 'g'],
  ['gr', 'g'],
  ['gramme', 'g'],
  ['kg', 'kg'],
  ['kilo', 'kg'],
  ['kilogramme', 'kg'],
  ['ml', 'ml'],
  ['millilitre', 'ml'],
  ['cl', 'cl'],
  ['centilitre', 'cl'],
  ['dl', 'dl'],
  ['decilitre', 'dl'],
  ['l', 'l'],
  ['litre', 'l'],
]);

/** The weight or the volume a number is followed by. */
export function readMetricUnit(text: string, at: number): { unit: MetricUnit; end: number } | null {
  const word = readWord(text, skipSpaces(text, at));
  const unit = word === null ? undefined : METRIC_UNITS.get(stem(word.word));
  // « couper en 2 l'oignon »: that l is an article.
  if (word === null || unit === undefined || /['’]/.test(text[word.end] ?? '')) {
    return null;
  }
  return { unit, end: text[word.end] === '.' ? word.end + 1 : word.end };
}

/** Where « de » or « d' » ends; `at` without one. */
export function skipOf(text: string, at: number): number {
  const word = readWord(text, skipSpaces(text, at));
  if (word?.word === 'de') {
    return word.end;
  }
  return word?.word === 'd' && /['’]/.test(text[word.end] ?? '') ? word.end + 1 : at;
}
