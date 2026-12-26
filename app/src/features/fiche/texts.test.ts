import {
  analysisCostText,
  backToOriginText,
  leftOutText,
  NO_BREAK_SPACE,
  originText,
  plainSpaces,
  portionsCaption,
  portionsValue,
  stepPortionsText,
  stepsPortionsText,
} from './texts';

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
    expect(plainSpaces(analysisCostText(1_400))).toBe("Coût de l'analyse : 0,0014 $");
  });
});

describe('The texts of the portions of a recipe', () => {
  const plain = (text: string | null) => text?.replaceAll(NO_BREAK_SPACE, ' ');

  test('portions written as a sentence are shown so until they are changed', () => {
    const portions = { written: 'Pour 4 pers.', servings: { count: 4, unit: 'pers.' }, chosen: 4 };
    const changed = { ...portions, chosen: 6 };

    expect(portionsValue(portions)).toBe('Pour 4 pers.');
    expect(plain(portionsValue(changed))).toBe('6 pers.');
    expect(plain(stepPortionsText(changed))).toBe('Pour 6 pers.');
    // One point only.
    expect(plain(originText(changed))).toBe("Recette d'origine : 4 pers.");
    expect(plain(stepsPortionsText(changed))).toBe(
      'En couleur : recalculé. Le reste est écrit pour 4 pers.',
    );
    expect(plain(backToOriginText(changed))).toBe('Revenir à 4');
  });

  test('blank portions are not given', () => {
    expect(portionsCaption({ written: ' ', servings: null, chosen: 1 })).toBe(
      'Portions non précisées',
    );
  });
});

describe('What the note left out ends with one sign', () => {
  test.each([
    ['le bootcamp', 'le bootcamp.'],
    ['le bootcamp, son prix et ses dates…', 'le bootcamp, son prix et ses dates…'],
    ['la question « lequel choisir ? »', 'la question « lequel choisir ? ».'],
    ['lequel choisir ?', 'lequel choisir ?'],
    ['le jeu Hop !', 'le jeu Hop !'],
    ['les prix, etc.', 'les prix, etc.'],
  ])('%s', (subject, said) => {
    expect(plainSpaces(leftOutText(subject, 'image'))).toBe(
      `Laissé de côté à ta demande : ${said} Ton image garde tout.`,
    );
  });
});
