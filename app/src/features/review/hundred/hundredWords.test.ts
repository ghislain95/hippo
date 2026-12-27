import { hundredTexts, hundredWords } from './hundredWords';

const NO_BREAK = '\u00a0';

test('The hundreds are spelled as French does', () => {
  for (const [hundred, words] of [
    [100, 'Cent'],
    [200, 'Deux cents'],
    [900, 'Neuf cents'],
    [1_000, 'Mille'],
    [1_100, 'Mille cent'],
    [2_000, 'Deux mille'],
    [2_100, 'Deux mille cent'],
    [2_300, 'Deux mille trois cents'],
    [9_900, 'Neuf mille neuf cents'],
    // In figures from there on, and never cut at their space.
    [10_000, `10${NO_BREAK}000`],
    [12_300, `12${NO_BREAK}300`],
    [100_000, `100${NO_BREAK}000`],
  ] as const) {
    expect(hundredWords(hundred)).toBe(words);
    expect(hundredTexts(hundred)).toEqual({
      title: `${words}.`,
      sentence: `${words} choses que tu n'as plus besoin de retenir.`,
    });
  }
});

test('every hundred up to ten thousand has its own words, with one capital, the first letter', () => {
  const all = Array.from({ length: 99 }, (_, index) => hundredWords(100 * (index + 1)));

  expect(new Set(all).size).toBe(99);
  for (const words of all) {
    expect(words).toMatch(/^[A-Z][a-z]+( [a-z]+)*$/);
    // « cent » is never plural before another word, nor « mille » ever.
    expect(words).not.toMatch(/cents |milles/);
  }
});
