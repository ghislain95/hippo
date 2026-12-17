import { NO_BREAK_SPACE } from '@/features/library/itemText';

import {
  isNumberWord,
  matchAt,
  readAmount,
  readMetricUnit,
  skipOf,
  skipSpaces,
  withPlainSpaces,
  type MetricUnit,
} from './reading';
import { agree, isPlural, stem, stems, wordsOf } from './words';

/** A quantity read with certainty (RG-108, design D1). */
export type Quantity = {
  /** « environ  », as written. */
  prefix: string;
  low: number;
  /** The end of a range; null for one number. */
  high: number | null;
  /** Between the two, as written. */
  separator: string;
  /** Null: a spoon, a counted thing or nothing, then in `rest`. */
  unit: MetricUnit | null;
  /** What follows the number and its metric unit, as written. */
  rest: string;
};

const ABOUT = /(?:environ|env\.?|~) */iy;

/**
 * Reads the quantity of an ingredient, or of a step, from its free text. Null means « not sure »:
 * a quantity kept is better than a wrong one.
 */
export function readQuantity(text: string): Quantity | null {
  const plain = withPlainSpaces(text).trim();
  const prefix = matchAt(ABOUT, plain, 0)?.[0] ?? '';
  const amount = readAmount(plain, prefix.length);
  if (amount === null || !amount.sound) {
    return null;
  }
  const { low, high, separator } = amount;
  // « 3/4 de litre »
  const metric = readMetricUnit(plain, low < 1 ? skipOf(plain, amount.end) : amount.end);
  const unit = metric?.unit ?? null;
  if (amount.ambiguous && unit !== 'kg' && unit !== 'l') {
    return null;
  }
  const rest = plain.slice(metric?.end ?? amount.end);
  const others = withoutWeightOfEach(rest, unit);
  if (!isPlainRest(others) || wordsOf(others).some((word) => RATE_UNITS.has(stem(word)))) {
    return null;
  }
  if (amount.slashed && mayBeRange(plain.slice(amount.end))) {
    return null;
  }
  if (unit === null && (high ?? low) < 2 && isVagueMeasure(rest)) {
    return null;
  }
  return { prefix, low, high, separator, unit, rest };
}

/** « 10 g au litre »: a weight or a volume that is not the one of the number. */
const RATE_UNITS = stems('litre', 'kilo', 'kilogramme', 'kg');

/** Whether « 2/3 » may be two to three: bare, or before a plural, « 2/3 gousses ». */
function mayBeRange(after: string): boolean {
  const [word] = /[\p{L}\p{M}]+/u.exec(after.slice(skipOf(after, 0))) ?? [];
  return word === undefined || isPlural(word);
}

/** What changes the number before it, or does not follow the portions. */
const NOT_COUNTED = stems(
  // A number in disguise
  ...['demi', 'demie', 'quart', 'tiers', 'moitié', 'dizaine', 'douzaine', 'quinzaine'],
  ...['vingtaine', 'trentaine', 'cinquantaine', 'centaine', 'vingt', 'cent', 'mille'],
  // A size
  ...['cm', 'mm', 'centimètre', 'millimètre'],
  // A multiple of something else, an amount for each
  ...['fois', 'par', 'chaque', 'chacun', 'chacune'],
);

/**
 * Whether what follows a number leaves it as it is read: nothing, or words, none of which is
 * another number, a size or a share.
 */
export function isPlainRest(rest: string): boolean {
  return (
    /^ *(?:$|[\p{L}(,])/u.test(rest) &&
    !/\p{N}/u.test(rest) &&
    !wordsOf(rest).some((word) => isNumberWord(word) || NOT_COUNTED.has(stem(word)))
  );
}

/**
 * « boîtes de 400 g » without its weight, which is the one of each thing and does not change. Any
 * other number stays, and makes the quantity unsure.
 */
function withoutWeightOfEach(rest: string, unit: MetricUnit | null): string {
  const before = unit === null ? /^[^\p{N}]* de +(?=\d)/u.exec(rest) : null;
  const weight = before === null ? null : readAmount(rest, before[0].length);
  const measured = weight === null ? null : readMetricUnit(rest, weight.end);
  return before === null || measured === null ? rest : before[0] + rest.slice(measured.end);
}

/** The measures nobody counts when there is one: « une pincée », « un filet », « 1 noix ». */
const VAGUE = stems(
  ...['pincée', 'filet', 'noix', 'noisette', 'peu', 'trait', 'goutte', 'soupçon', 'nuage'],
  'doigt',
);

/** « belle pincée de sel », but not « tranche de filet ». */
function isVagueMeasure(rest: string): boolean {
  const words = wordsOf(rest);
  const of = words.findIndex((word) => word === 'de' || word === 'd');
  return words.slice(0, of === -1 ? undefined : of).some((word) => VAGUE.has(stem(word)));
}

/** A number as it is shown, its metric unit (empty without one), and what it is worth rounded. */
type Shown = { number: string; unit: string; value: number };

function textOf({ number, unit }: Shown): string {
  return unit === '' ? number : `${number}${NO_BREAK_SPACE}${unit}`;
}

/**
 * The text of a quantity multiplied by `factor` (design D2). `scaled` is false when the text is
 * kept: not read with certainty, or too small to be measured once multiplied.
 */
export function scaleQuantity(text: string, factor: number): { text: string; scaled: boolean } {
  const kept = { text, scaled: false };
  const quantity = factor === 1 ? null : readQuantity(text);
  if (quantity === null) {
    return kept;
  }
  const { prefix, low, high, separator, unit, rest } = quantity;
  const show = (amount: number) =>
    unit === null ? showCounted(amount * factor) : showMeasured(amount * factor, unit);
  const from = show(low);
  const to = high === null ? from : show(high);
  if (from === null || to === null) {
    return kept;
  }
  let start = '';
  // Both ends of a range may round to the same.
  if (textOf(from) !== textOf(to)) {
    start = (from.unit === to.unit ? from.number : textOf(from)) + separator;
  }
  const after = unit === null ? thingsOf(rest, high ?? low, to.value) : rest;
  return { text: `${prefix}${start}${textOf(to)}${after}`, scaled: true };
}

/** What is counted, in agreement with its new number. */
function thingsOf(rest: string, before: number, after: number): string {
  const areSeveral = after >= 2;
  const agreed = before >= 2 === areSeveral;
  if (rest === '') {
    // The name of the ingredient follows, and is never rewritten: « 2 × citron », « 1 × œufs ».
    return agreed || after < 1 ? '' : `${NO_BREAK_SPACE}×`;
  }
  if (rest.startsWith(',')) {
    return rest;
  }
  const things = rest.slice(skipSpaces(rest, 0));
  return NO_BREAK_SPACE + (agreed ? things : agree(things, areSeveral));
}

/** How many of the smallest unit of its kind each one is. */
const SIZES: Record<MetricUnit, number> = { g: 1, kg: 1000, ml: 1, cl: 10, dl: 100, l: 1000 };

/** A weight or a volume, in the unit that suits its size; null when it rounds to nothing. */
function showMeasured(amount: number, unit: MetricUnit): Shown | null {
  const weight = unit === 'g' || unit === 'kg';
  const small = weight ? 'g' : unit === 'ml' ? 'ml' : 'cl';
  const size = amount * SIZES[unit];
  const inSmall = size / SIZES[small];
  const value = roundTo(inSmall, stepOf(inSmall));
  if (value === 0) {
    return null;
  }
  return value * SIZES[small] < 1000
    ? { number: decimal(value), unit: small, value }
    : { number: decimal(roundTo(size / 1000, 0.05)), unit: weight ? 'kg' : 'l', value };
}

/** « 1,25 », without useless zeros. */
function decimal(value: number): string {
  return String(Number(value.toFixed(2))).replace('.', ',');
}

function stepOf(value: number): number {
  if (value >= 100) {
    return 5;
  }
  if (value >= 10) {
    return 1;
  }
  return value >= 5 ? 0.5 : 0.1;
}

function roundTo(value: number, step: number): number {
  // A hair more: 0.35 / 0.1 is 3.4999…, and a half goes up.
  return Math.round(value / step + 1e-9) * step;
}

const PARTS: readonly (readonly [number, string])[] = [
  [0, ''],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [1 / 2, '½'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
  [1, ''],
];

/** The only part small enough when there is no whole. */
const EIGHTH = [1 / 8, '⅛'] as const;

/** A spoon or a counted thing: « 4 ½ », whole from ten on; null when it rounds to nothing. */
function showCounted(amount: number): Shown | null {
  if (amount >= 10) {
    const value = Math.round(amount);
    return { number: String(value), unit: '', value };
  }
  // A hair more: three times a third is one.
  const whole = Math.floor(amount + 1e-9);
  const left = amount - whole;
  const parts = whole === 0 ? [...PARTS, EIGHTH] : PARTS;
  const [part, sign] = parts.reduce((nearest, next) =>
    Math.abs(next[0] - left) < Math.abs(nearest[0] - left) ? next : nearest,
  );
  const value = whole + part;
  if (value === 0) {
    return null;
  }
  const units = part === 1 ? whole + 1 : whole;
  const number = [units === 0 ? '' : units, sign].filter(Boolean).join(NO_BREAK_SPACE);
  return { number, unit: '', value };
}
