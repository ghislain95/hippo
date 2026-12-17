import { analysisCostLabel, analysisCostText, NO_BREAK_SPACE } from './texts';

/** The text as drawn: no-break spaces before the colon and `$`. */
const drawn = (text: string) => text.replace(/ (?=[:$])/g, NO_BREAK_SPACE);

describe('The cost of an analysis is written in dollars', () => {
  test('The cost has four decimals and is never zero', () => {
    expect([1_400, 28_600, 1_234_567, 12].map(analysisCostText)).toEqual(
      ['0,0014 $', '0,0286 $', '1,2346 $', '0,0001 $'].map((cost) =>
        drawn(`Coût de l'analyse : ${cost}`),
      ),
    );
  });

  test.each([
    [1, '0,0001 $'],
    [149, '0,0001 $'],
    [150, '0,0002 $'],
    [10_000, '0,0100 $'],
    [5_000_000, '5,0000 $'],
  ])('%d millionths', (microUsd, expected) => {
    expect(analysisCostText(microUsd)).toBe(drawn(`Coût de l'analyse : ${expected}`));
  });

  test('VoiceOver reads the same words with plain spaces', () => {
    expect(analysisCostLabel(1_400)).toBe("Coût de l'analyse : 0,0014 $");
  });
});
