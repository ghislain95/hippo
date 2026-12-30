/** The names of the phases, in the order of a lunation: an instant, then what is between two. */
const NAMES = [
  'Nouvelle lune',
  'Premier croissant',
  'Premier quartier',
  'Lune gibbeuse croissante',
  'Pleine lune',
  'Lune gibbeuse décroissante',
  'Dernier quartier',
  'Dernier croissant',
] as const;

export type MoonName = (typeof NAMES)[number];

export type MoonPhase = {
  /** How much of its disc is lit, from 0 to 1. */
  lit: number;
  /** From the new moon to the full one. */
  grows: boolean;
  name: MoonName;
};

/** The Julian day of the epoch of Unix, that of the year 2000, and the days of a century. */
const [UNIX_DAY, YEAR_2000, CENTURY] = [2_440_587.5, 2_451_545, 36_525];

/** An instant lasts the day around it: half of what the moon goes in a day, in degrees, on each side. */
const AROUND = 6.1;

const sin = (degrees: number) => Math.sin((degrees * Math.PI) / 180);
const cos = (degrees: number) => Math.cos((degrees * Math.PI) / 180);

/**
 * The phase of the moon at a time (sea-fantasies design D4), right to less than a degree over this century:
 * the angle of phase of Meeus, « Astronomical Algorithms », chapter 48, formula 48.4. Pure.
 */
export function moonAt(ms: number): MoonPhase {
  const century = (ms / 86_400_000 + UNIX_DAY - YEAR_2000) / CENTURY;
  /** How far the mean moon is from the sun, then where the sun and the moon are on their orbits. */
  const mean = 297.8501921 + 445_267.1114034 * century;
  const sun = 357.5291092 + 35_999.0502909 * century;
  const moon = 134.9633964 + 477_198.8675055 * century;
  /** From the sun to the moon, in degrees: 0 at the new moon, 180 at the full one. */
  const from =
    mean +
    6.289 * sin(moon) -
    2.1 * sin(sun) +
    1.274 * sin(2 * mean - moon) +
    0.658 * sin(2 * mean) +
    0.214 * sin(2 * moon) +
    0.11 * sin(mean);
  const elongation = ((from % 360) + 360) % 360;
  return {
    lit: (1 - cos(elongation)) / 2,
    grows: elongation < 180,
    name: nameOf(elongation),
  };
}

function nameOf(elongation: number): MoonName {
  const quarter = Math.round(elongation / 90);
  const instant = Math.abs(elongation - quarter * 90) <= AROUND;
  const place = instant ? 2 * quarter : 2 * Math.floor(elongation / 90) + 1;
  return NAMES[place % NAMES.length]!;
}
