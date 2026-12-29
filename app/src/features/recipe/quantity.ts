import { NO_BREAK_SPACE } from '@/features/library/itemText';

import { metricSize } from './metric';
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
import { agree, fold, isPlural, SPOONS, stem, stems, wordsOf } from './words';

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
 * The text of a quantity multiplied by `factor` (design D2), before the name of its ingredient.
 * `scaled` is false when the text is kept: not read with certainty, or too small to be measured once
 * multiplied.
 */
export function scaleQuantity(text: string, factor: number): { text: string; scaled: boolean } {
  const sum = factor === 1 ? null : sumOf([{ text, factor }]);
  const written = sum === null ? null : write(sum.words, sum.total);
  if (sum === null || written === null) {
    return { text, scaled: false };
  }
  const { low, high, unit, rest } = sum.words;
  // The name follows, and is never rewritten: « 2 × citron », « 1 × œufs ».
  const agrees = (high ?? low) >= 2 === written.value >= 2 || written.value < 1;
  const mark = unit === null && rest === '' && !agrees ? `${NO_BREAK_SPACE}×` : '';
  return { text: written.text + mark, scaled: true };
}

type Range = Pick<Quantity, 'low' | 'high'>;

/** An amount in the words of `quantity`; null when it rounds to nothing. */
function write(
  { prefix, high: second, low: first, separator, unit, rest }: Quantity,
  { low, high }: Range,
  showThings = showCounted,
): { text: string; value: number } | null {
  const show = (amount: number) =>
    unit === null ? showThings(amount) : showMeasured(amount, unit);
  const from = show(low);
  const to = high === null ? from : show(high);
  if (from === null || to === null) {
    return null;
  }
  let start = '';
  // Both ends of a range may round to the same.
  if (textOf(from) !== textOf(to)) {
    start = (from.unit === to.unit ? from.number : textOf(from)) + separator;
  }
  const after = unit === null ? thingsOf(rest, second ?? first, to.value) : rest;
  return { text: `${prefix}${start}${textOf(to)}${after}`, value: to.value };
}

/** What is counted, in agreement with its new number. */
function thingsOf(rest: string, before: number, after: number): string {
  if (rest === '' || rest.startsWith(',')) {
    return rest;
  }
  const things = rest.slice(skipSpaces(rest, 0));
  // « 1/4 de tasse » four times is « 1 tasse »; « 1/2 de la pâte » is no such unit.
  const named =
    before < 1 && after >= 1
      ? things.replace(/^(?:de +(?!l(?:a|es?)?(?!\p{L}))|d['’] *)/iu, '')
      : things;
  const areSeveral = after >= 2;
  return NO_BREAK_SPACE + (before >= 2 === areSeveral ? named : agree(named, areSeveral));
}

/**
 * A quantity as its fiche writes it, and what it is multiplied by. With the `name` of its ingredient,
 * an American measure is read in its metric equivalent (RG-166); without it, as it is written.
 */
export type Share = { text: string; factor: number; name?: string };

/** What a metric equivalent starts with, wherever it is shown. */
export const ABOUT_SIGN = `≈${NO_BREAK_SPACE}`;

/** A text with metric equivalents, « ≈ 240 g », as VoiceOver reads it. */
export function equivalentLabel(text: string): string {
  return text.replaceAll('≈', 'environ');
}

/** An American measure in grams or in millilitres; null for any other. */
function toMetric({ low, high, separator, unit, rest }: Quantity, name: string): Quantity | null {
  const size = unit === null ? metricSize(rest, name) : null;
  return size === null
    ? null
    : {
        prefix: '',
        low: low * size.size,
        high: high === null ? null : high * size.size,
        separator,
        unit: size.unit,
        rest: '',
      };
}

/** A share as it is counted, and whether it was converted. */
function readShare({ text, name }: Share): { quantity: Quantity; converted: boolean } | null {
  const quantity = readQuantity(text);
  if (quantity === null) {
    return null;
  }
  const metric = name === undefined ? null : toMetric(quantity, name);
  return { quantity: metric ?? quantity, converted: metric !== null };
}

/**
 * « ≈ 240 g »: the metric equivalent of an American measure, on its exact amount (RG-166); null when
 * there is nothing to convert.
 */
export function metricText(share: Required<Share>): string | null {
  return readShare(share)?.converted === true ? totalText([share], { toBuy: false }) : null;
}

const TABLESPOON = /^(?:cs|cas|(?:c|cuil\w*) a s(?:oupe)?)$/;
const TEASPOON = /^(?:cc|cac|(?:c|cuil\w*) a c(?:afe)?)$/;

/** Only quantities of the same kind are added up (shopping-list design D4). */
export function quantityKind(text: string, name?: string): string {
  const read = readShare({ text, factor: 1, name });
  if (read === null) {
    return `text ${fold(text.trim())}`;
  }
  const { unit, rest } = read.quantity;
  if (unit !== null) {
    return isWeight(unit) ? 'weight' : 'volume';
  }
  const words = wordsOf(rest).join(' ');
  if (TABLESPOON.test(words) || TEASPOON.test(words)) {
    return TABLESPOON.test(words) ? 'tablespoon' : 'teaspoon';
  }
  // The figures too: « boîtes de 400 g » are not « boîtes de 800 g ».
  return `things ${(rest.match(/[\p{L}\p{M}]+|\p{N}+/gu) ?? []).map(stem).join(' ')}`;
}

/** The sum of quantities of the same kind, in the words of the first; null when one is not read. */
function sumOf(
  shares: readonly Share[],
): { words: Quantity; total: Range; converted: boolean } | null {
  const read = shares.flatMap((share) => readShare(share) ?? []);
  const quantities = read.map(({ quantity }) => quantity);
  const converted = read.some((one) => one.converted);
  const [first] = quantities;
  if (first === undefined || quantities.length < shares.length) {
    return null;
  }
  const amounts = quantities.map(({ unit, low, high }, at) => {
    const size = ((shares[at]?.factor ?? 1) * sizeOf(unit)) / sizeOf(first.unit);
    return { low: low * size, high: (high ?? low) * size };
  });
  const sum = (end: 'low' | 'high') => amounts.reduce((all, amount) => all + amount[end], 0);
  const isRange = quantities.some(({ high }) => high !== null);
  return {
    words: {
      ...first,
      // « environ » is said once.
      prefix: converted
        ? ABOUT_SIGN
        : (quantities.find(({ prefix }) => prefix !== '')?.prefix ?? ''),
      separator: quantities.find(({ separator }) => separator !== '')?.separator ?? '',
      // « 500 g égouttés » and « 200 g »; things of the same kind have the same words.
      rest:
        first.unit === null || quantities.every(({ rest }) => rest === first.rest)
          ? first.rest
          : '',
    },
    total: { low: sum('low'), high: isRange ? sum('high') : null },
    converted,
  };
}

/** What is counted but never bought by the piece: a spoon, a glass, a cup, an American weight. */
const MEASURES: ReadonlySet<string> = new Set([
  ...SPOONS,
  ...stems('verre', 'tasse', 'mug', 'bol', 'louche', 'poignée', 'pincée', 'goutte', 'trait'),
  // Kept as the source gives them, so not among the metric units: converted beside it (RG-166).
  ...stems('lb', 'oz', 'once'),
]);

/** An egg, a clove, a tin, when there is not a whole number of them. */
function isCutThing({ unit, rest }: Quantity, { low, high }: Range): boolean {
  return (
    unit === null &&
    !wordsOf(rest).some((word) => MEASURES.has(stem(word))) &&
    [low, high ?? low].some((amount) => Math.abs(amount - Math.round(amount)) > 1e-6)
  );
}

function wholeOf(amount: number): number {
  return Math.ceil(amount - 1e-6);
}

function showWhole(amount: number): Shown {
  const value = wholeOf(amount);
  return { number: String(value), unit: '', value };
}

/**
 * What quantities of the same kind come to, added on their exact amounts and rounded once; with
 * `toBuy`, what is bought whole is rounded up (RG-109). On its own, not before a name.
 */
export function totalText(shares: readonly Share[], { toBuy }: { toBuy: boolean }): string {
  const [first] = shares;
  const sum = sumOf(shares);
  if (first !== undefined && sum === null && shares.length > 1) {
    // Not read, so the same text each time (`quantityKind`).
    return `${shares.length}${NO_BREAK_SPACE}×${NO_BREAK_SPACE}${first.text}`;
  }
  const cut = toBuy && sum !== null && isCutThing(sum.words, sum.total);
  const isWritten = shares.length === 1 && first?.factor === 1 && !cut && sum?.converted !== true;
  if (first === undefined || sum === null || isWritten) {
    return first?.text ?? '';
  }
  return write(sum.words, sum.total, cut ? showWhole : showCounted)?.text ?? first.text;
}

/** Whether its text is shown as the fiche writes it although it is multiplied: that must be said. */
export function isKept({ text, factor }: Share): boolean {
  return factor !== 1 && !scaleQuantity(text, factor).scaled;
}

/** Whether `after` asks to buy more than `before`; false when they cannot be compared. */
export function needsMore(before: Share, after: Share): boolean {
  const [had, needed] = [before, after].map((share) => {
    const sum = sumOf([share]);
    if (sum === null) {
      return null;
    }
    const most = sum.total.high ?? sum.total.low;
    return isCutThing(sum.words, sum.total) ? wholeOf(most) : most * sizeOf(sum.words.unit);
  });
  return (
    had != null &&
    needed != null &&
    quantityKind(before.text, before.name) === quantityKind(after.text, after.name) &&
    needed > had + 1e-6
  );
}

/** How many of the smallest unit of its kind each one is. */
const SIZES: Record<MetricUnit, number> = { g: 1, kg: 1000, ml: 1, cl: 10, dl: 100, l: 1000 };

function sizeOf(unit: MetricUnit | null): number {
  return unit === null ? 1 : SIZES[unit];
}

function isWeight(unit: MetricUnit): boolean {
  return unit === 'g' || unit === 'kg';
}

/** A weight or a volume, in the unit that suits its size; null when it rounds to nothing. */
function showMeasured(amount: number, unit: MetricUnit): Shown | null {
  const weight = isWeight(unit);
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
export function decimal(value: number): string {
  return String(Number(value.toFixed(2))).replace('.', ',');
}

export function stepOf(value: number): number {
  if (value >= 100) {
    return 5;
  }
  if (value >= 10) {
    return 1;
  }
  return value >= 5 ? 0.5 : 0.1;
}

export function roundTo(value: number, step: number): number {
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
