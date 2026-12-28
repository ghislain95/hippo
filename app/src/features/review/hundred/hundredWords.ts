const DIGITS = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf'];

/** From there on, in figures: at ten items a day, in three years. */
const IN_FIGURES = 10_000;

/**
 * A hundred as French spells it, with its capital (hundredth-item design D9): « Deux mille trois cents ».
 * Beyond nine thousand nine hundred, in figures, their space never at the end of a line.
 */
export function hundredWords(hundred: number): string {
  if (hundred >= IN_FIGURES) {
    return String(hundred).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  }
  const [thousands, hundreds] = [Math.floor(hundred / 1_000), (hundred % 1_000) / 100];
  const words = [
    thousands > 1 ? DIGITS[thousands] : '',
    // Never with an s.
    thousands > 0 ? 'mille' : '',
    hundreds > 1 ? DIGITS[hundreds] : '',
    // With one when it is multiplied: nothing ever comes after it here.
    hundreds > 1 ? 'cents' : hundreds === 1 ? 'cent' : '',
  ]
    .filter((word) => word !== '')
    .join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** What a touch does, for VoiceOver: with it, the moment does not close by itself. */
export const CLOSES = 'Ferme la revue.';

/** What the ink says of a hundred (RG-153): VoiceOver reads the two as one. */
export function hundredTexts(hundred: number): { title: string; sentence: string } {
  const words = hundredWords(hundred);
  return {
    title: `${words}.`,
    sentence: `${words} choses que tu n'as plus besoin de retenir.`,
  };
}
