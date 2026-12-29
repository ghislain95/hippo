// What a step shows beside its American measures (RG-166, metric-measures design D3).
import { NO_BREAK_SPACE } from '@/features/library/itemText';

import { cupWeight } from './metric';
import { ABOUT_SIGN, decimal, metricText, roundTo, stepOf } from './quantity';
import { holdsMetric, readAmount, skipOf, withPlainSpaces } from './reading';
import { amountsIn, namedAt, stepEdits, type StepEdit } from './stepQuantities';
import { stem, wordsOf } from './words';

/** An American measure found in a step, and what it is worth, « ≈ » left out. */
type Measure = { start: number; end: number; metric: string; given: boolean };

const AMERICAN = /[°º] *F|fahrenheit|pouce|tasse|\boz\b|\blbs?\b|\bonces?\b/i;

/**
 * What a step shows in another way than written, in order: its amounts that follow the portions, then
 * after each American measure its metric equivalent, an edit that starts where it ends.
 */
export function editsOfStep(text: string, names: readonly string[], factor: number): StepEdit[] {
  const scaled = stepEdits(text, names, factor);
  if (!AMERICAN.test(text)) {
    return scaled;
  }
  const plain = withPlainSpaces(text);
  const factorAt = (at: number) => (scaled.some(({ start }) => start === at) ? factor : 1);
  const measures = [
    ...temperaturesIn(plain),
    ...sizesIn(plain),
    ...amountsOf(plain, names, factorAt),
  ];
  const added = measures.flatMap(({ end, metric, given }) => {
    // « 1 lb (16 oz) »: the second one says it for both.
    const other = end + otherMeasure(plain, end);
    const isSaidThere = measures.some((next) => next.end > end && next.end <= other);
    return given || isSaidThere ? [] : [addition(plain, end, metric)];
  });
  return [...scaled, ...added].sort((one, other) => one.start - other.start);
}

/** « 4 oz (1/2 tasse) »: the source gives two American measures, one of them in parentheses. */
const OTHER_MEASURE = /^ *\([^()]*(?:tasse|oz|lb|once)[^()]*(?=\))/iu;

/** How far such parentheses go after a measure. */
function otherMeasure(text: string, end: number): number {
  return OTHER_MEASURE.exec(text.slice(end))?.[0].length ?? 0;
}

function addition(text: string, end: number, metric: string): StepEdit {
  // « 4 oz. de beurre »: that point is the one of the unit.
  const unitPoint = /^\. +\p{Ll}/u.test(text.slice(end)) ? 1 : 0;
  const at = end + (otherMeasure(text, end) || unitPoint);
  const before = text.slice(0, at);
  const isInside = before.lastIndexOf('(') > before.lastIndexOf(')');
  const shown = `${ABOUT_SIGN}${metric}`;
  return { start: at, end: at, text: isInside ? `, ${shown}` : ` (${shown})` };
}

// --- Temperatures -----------------------------------------------------------

const FAHRENHEIT =
  /(?<![\p{L}\p{N}.,])([-−–]?\d{1,3})(?: *(à|ou|et|-|–) *([-−–]?\d{1,3}))? *(?:[°º] *F(?:ahrenheit)?|degrés? +F(?:ahrenheit)?)(?!\p{L})/giu;

/** The °C of the source is often further than next to it: « 180 °C (th. 6, 350 °F) ». */
const NEAR = 25;

/** « baisser le four de 25 °F », « 25 °F de moins »: a difference, which is no temperature. */
const CHANGED_BY =
  /(?:baiss|abaiss|rédui|diminu|augment|mont|hauss|élev|écart|différence|inférieur|supérieur|moins|plus)[^.,;:!?\n\d]* d(?:e +|['’])(?:environ +)?$/iu;
const LESS_OR_MORE = /^ *(?:de |en )?(?:moins|plus)(?!\p{L})/iu;
/** « jusqu'à une température interne de 165 °F », whatever the verb before it. */
const A_TEMPERATURE = /(?:une|à la) température(?: \p{L}+){0,3} de +(?:environ +)?$/iu;

/** A cold as low as a difference (« une marge de 5 °F ») is one only where the words say so. */
const COLD = 100;
const SAID_COLD =
  /(?:\(|(?<!\p{L})(?:à|entre) +(?:environ +)?|(?:dessous|dessus|(?:une|à la) température(?: \p{L}+){0,3}) de +(?:environ +)?)$/iu;

/** « 350 », « -10 »; a dash before a number too high to be below zero is one of a list. */
function degreesOf(written: string): number {
  const degrees = Number(written.replace(/^[-−–]/, ''));
  return degrees < COLD && /^\D/.test(written) ? -degrees : degrees;
}

function isTemperature(before: string, lowest: number, after: string): boolean {
  if (LESS_OR_MORE.test(after) || /[±+/] *$/.test(before)) {
    return false;
  }
  return lowest < COLD
    ? lowest < 0 || SAID_COLD.test(before)
    : A_TEMPERATURE.test(before) || !CHANGED_BY.test(before);
}

function temperaturesIn(text: string): Measure[] {
  return [...text.matchAll(FAHRENHEIT)].flatMap((found) => {
    const { 0: all, 1: first = '', 2: link, 3: second, index: start } = found;
    const end = start + all.length;
    const before = text.slice(0, start);
    // « entre 350 et 375 °F » is a range, « à 350 et 375 °F » is not.
    const isList = link === 'et' && !/entre +$/i.test(before);
    const degrees = (isList ? [second] : [first, second]).flatMap((written) =>
      written === undefined ? [] : [degreesOf(written)],
    );
    if (!isTemperature(before, Math.min(...degrees), text.slice(end))) {
      return [];
    }
    const around = [text.slice(Math.max(start - NEAR, 0), start), text.slice(end, end + NEAR)];
    return [
      {
        start,
        end,
        metric: `${degrees.map(celsius).join(' à ')}${NO_BREAK_SPACE}°C`,
        given: around.some((side) => /[°º] *C(?!\p{L})/u.test(side)),
      },
    ];
  });
}

/** From here on it is an oven, which is set to 5 °C near; below, meat or sugar, which is not. */
const OVEN = 250;

function celsius(fahrenheit: number): number {
  return roundTo(((fahrenheit - 32) * 5) / 9, fahrenheit >= OVEN ? 5 : 1);
}

// --- Sizes ------------------------------------------------------------------

/** « 1-1/2 » is one and a half, as American recipes write it. */
const NUMBER = '(?:(?:\\d+[ -])?\\d+[/⁄]\\d+|\\d* ?[⅛¼⅓½⅔¾]|\\d+(?:[.,]\\d+)?)';
const INCHES = new RegExp(
  `(?<![\\p{L}\\p{N}.,/⁄])(${NUMBER}(?: *(?:x|×|sur|par|à|ou|-|–) *${NUMBER}){0,2}) *(?:de +)?pouces?(?!\\p{L})`,
  'giu',
);
const PARTS = new RegExp(`(${NUMBER}) *(x|×|sur|par|à|ou|-|–)? *`, 'giu');
const CM_PER_INCH = 2.54;

/** « 1 pouce et demi », « 1 pouce 1/2 »; but « un moule de 9 pouces 25 minutes ». */
const SIZE_GOES_ON = /^ *(?:et +)?(?:demie?(?!\p{L})|quart|\d+[/⁄]\d|[⅛¼⅓½⅔¾])/u;

function sizesIn(text: string): Measure[] {
  return [...text.matchAll(INCHES)].flatMap(({ 0: all, 1: numbers = '', index: start }) => {
    const end = start + all.length;
    const parts = [...numbers.matchAll(PARTS)].map(([, number = '', link]) => ({
      cm: (readAmount(number.trim().replace('-', ' '), 0)?.low ?? 0) * CM_PER_INCH,
      link: link === undefined ? '' : /^(?:à|ou|-|–)$/i.test(link) ? ' à ' : ' x ',
    }));
    // « en 8 à 1 pouce du bord » is no range.
    const isRange = parts.every(
      ({ cm, link }, at) => link !== ' à ' || cm < (parts[at + 1]?.cm ?? 0),
    );
    if (!isRange || SIZE_GOES_ON.test(text.slice(end))) {
      return [];
    }
    const isSmall = parts.every(({ cm }) => cm < 1);
    const metric = parts
      .map(({ cm, link }) => {
        const size = isSmall ? roundTo(cm * 10, 1) : roundTo(cm, stepOf(cm));
        return decimal(size) + link;
      })
      .join('');
    return [
      {
        start,
        end,
        metric: `${metric}${NO_BREAK_SPACE}${isSmall ? 'mm' : 'cm'}`,
        given: isGivenIn('(?:cm|mm|centimètres?|millimètres?)', text, start, end),
      },
    ];
  });
}

// --- Amounts ----------------------------------------------------------------

/** « 1 tasse et demie », « 1 tasse + 2 c. à soupe », « 1 lb 4 oz »: the amount goes on. */
const GOES_ON = /^ *(?:(?:et|plus|\+) +)?(?:demie?(?!\p{L})|quart|[\d⅛¼⅓½⅔¾])/u;
/** The end of such an amount: what is before it is a part of it. */
const GOES_BEFORE =
  /\p{N} *(?:lbs?|oz|onces?|tasses?|livres?)\.? *(?:(?:et|plus|\+) +)?$|(?:c\.|cuill\p{L}*) *à *\p{L}+\.? *(?:et|plus|\+) +$/iu;
/** « 4 ramequins de 6 oz », « une canette de bière de 12 oz »: what one holds, not a weight. */
const HOLDING =
  /(?:ramequin|bocal|bocaux|canette|verre|tasse|mug|bol|bo[iî]te|conserve|pot|bouteille|moule|brique|louche)s?(?: \p{L}+){0,3} d(?:e +|['’])(?:environ +)?$/iu;

/** Where the name of an ingredient ends in a step. */
const NAME_END =
  /[^\p{L}\p{M}\p{N}'’ -]| (?:et|ou|tout en|pendant|dans|puis|avec|à|au|aux|sur|pour|par|sans|jusqu|petit à|peu à|\p{L}+ment|en (?:\p{L}+ant|pluie|filet|plusieurs|une|deux|trois))(?!\p{L})/iu;

/** The ingredient after an amount, in the words of the step: « de riz cuit, puis… » is « riz cuit ». */
function nameHere(after: string): string {
  const [name = ''] = after.replace(/^ *(?:de |d['’])? */, '').split(NAME_END);
  return name;
}

/** The last name before parentheses that hold its amount: « le beurre et le lait (8 oz) ». */
const NAME_BEFORE = /.*(?<!\p{L})(?:(?:les?|la|du|des) |l['’])([^()\d.,;:!?\n]*?) *\([^()]*$/isu;

/**
 * What ounces are of, a liquid being measured and anything else weighed: the name after them, past
 * parentheses (« 8 oz (1 tasse) de lait »), or the one before those they are in.
 */
function weighedNames(before: string, after: string, names: readonly string[]): string[] {
  const past = after.replace(/^ *\([^()]*\)|^[^()]*\)/, '');
  const isAfter = !/^[^()]*\)/.test(after) || /^ *(?:de |d['’])/.test(past);
  const said = isAfter ? nameHere(past) : (NAME_BEFORE.exec(before)?.[1] ?? '');
  const words = stemsOf(said);
  const fuller = names.filter((name) => {
    const all = new Set(stemsOf(name));
    return words.length > 0 && words.every((word) => all.has(word));
  });
  // The list may say it more fully: « lait concentré » for « 14 oz de lait ».
  const isListed = fuller.some((name) => stemsOf(name).length === words.length);
  return isListed || fuller.length === 0 ? [said] : fuller;
}

function stemsOf(name: string): string[] {
  return wordsOf(name).map(stem);
}

/**
 * Whether a cup of what the step names weighs what the one of the list does: « farine » for « farine
 * complète »; but « riz cuit » is not the raw rice of the list, nor « sucre glace » its sugar.
 */
function weighsAs(here: string, name: string): boolean {
  const words = new Set(stemsOf(name));
  const weight = cupWeight(here);
  return (
    weight !== null &&
    (weight === cupWeight(name) || stemsOf(here).every((word) => words.has(word)))
  );
}

function amountsOf(
  text: string,
  names: readonly string[],
  factorAt: (start: number) => number,
): Measure[] {
  return amountsIn(text).flatMap(({ start, end, article, attached }) => {
    const written = text.slice(start, end);
    const after = text.slice(end);
    const named = namedAt(text, end, names);
    const isCup = /tasses?$/i.test(written);
    // « répartir dans 4 tasses », « servir avec une tasse de thé »
    const isVessel = isCup && named.length === 0 && (article || skipOf(text, end) === end);
    const before = text.slice(0, start);
    const isPart = GOES_ON.test(after) || GOES_BEFORE.test(before);
    if (attached || isVessel || isPart || HOLDING.test(before)) {
      return [];
    }
    const factor = factorAt(start);
    const equivalentOf = (name: string) => metricText({ text: written, name, factor });
    const here = nameHere(after);
    const meant = isCup
      ? named.map((name) => (weighsAs(here, name) ? name : ''))
      : weighedNames(before, after, names);
    const known = new Set(meant.map(equivalentOf));
    const [metric = null] = known.size === 1 ? known : [equivalentOf('')];
    if (metric === null) {
      return [];
    }
    const given =
      isGivenAfter(after) ||
      isGivenIn('(?:kg|gr?|grammes?|[mcd]?l|(?:milli|centi|déci)?litres?)', text, start, end);
    return [{ start, end, metric: metric.slice(ABOUT_SIGN.length), given }];
  });
}

/** « 1 lb (16 oz, 450 g) »: the metric measure is the second one in the parentheses, for both. */
function isGivenAfter(after: string): boolean {
  const [, beside = ''] = /^ *\(([^()]*)\)/.exec(after) ?? [];
  return (
    holdsMetric(beside) ||
    /^ *[,;] *(?:soit |ou |environ )*\d[\d.,]* *(?:kg|gr?|[mcd]?l) *\)/iu.test(after)
  );
}

/** Whether the source gives the metric measure itself, before this one or after: « 4 oz (115 g) ». */
function isGivenIn(units: string, text: string, start: number, end: number): boolean {
  const metric = `\\d[\\d.,/ x×à–-]* *${units}(?!\\p{L})`;
  const between = '[^.,;:!?\\n\\d]*';
  // « de beurre demi-sel », « ou 100 g de margarine »: a dash and « ou » join only what they touch.
  const link = `(?:${between}(?:[([/=≈~]|,? *(?<!\\p{L})soit(?!\\p{L}))${between}| *(?:[-–]|ou ) *)`;
  return (
    new RegExp(`^${link}${metric}`, 'iu').test(text.slice(end)) ||
    new RegExp(`${metric}${link}$`, 'iu').test(text.slice(0, start))
  );
}
