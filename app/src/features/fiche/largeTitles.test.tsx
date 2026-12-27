// The largest texts of a fiche, the title of its item and what a step of « Pas à pas » is written in, go
// down a size at the accessibility text sizes, as the titles of the other screens do: iOS cuts in two a
// word wider than its line. jest lays nothing out: the sizes alone are read here.
import { screen, within } from 'expo-router/testing-library';

import {
  anAnalysedItem,
  openFiche,
  plain,
  recipeExample,
  techArticleFiche,
  turnPage,
  tutorialFiche,
} from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { press, styleOf } from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

const TITLE = 'Trois cafés calmes pour travailler';
const { titleSizes, textSizes } = tokens;

afterEach(async () => {
  await tearDown();
  await setFontScale();
});

describe.each([
  ['the usual text size', 1, 'heading'],
  ['the largest standard one', 1.353, 'heading'],
  ['the first accessibility one', 1.786, 'subheading'],
  ['the largest accessibility one', 3.571, 'subheading'],
] as const)('At %s', (_what, scale, size) => {
  test(`the title of the item is a ${size}`, async () => {
    await openFiche([anAnalysedItem(techArticleFiche(), { title: TITLE })]);
    await setFontScale(scale);

    // The bar has one too, on a line.
    const title = screen.getAllByText(TITLE).find(({ props }) => props.selectable === true)!;
    expect(styleOf(title).fontSize).toBe(titleSizes[size]);
    expect(title.props.numberOfLines).toBeUndefined();
  });

  test('so is the title of a step of a tutorial', async () => {
    const fiche = tutorialFiche();
    await openFiche([anAnalysedItem(fiche, { title: TITLE })]);
    await press(screen.getAllByText('Pas à pas')[0]!);
    await setFontScale(scale);
    await turnPage('Suivante');

    const title = within(screen.getByTestId('step-mode')).getByText(fiche.steps[0]!.title);
    expect(styleOf(title).fontSize).toBe(titleSizes[size]);
    expect(title.props.numberOfLines).toBeUndefined();
  });

  test('so is the text of a step of a recipe', async () => {
    const fiche = recipeExample();
    await openFiche([anAnalysedItem(fiche, { title: TITLE })]);
    await press(screen.getAllByText('Pas à pas')[0]!);
    await setFontScale(scale);
    await turnPage('Suivante');

    const step = within(screen.getByTestId('step-mode')).getByText(plain(fiche.steps[0]!));
    expect(styleOf(step).fontSize).toBe(textSizes[size]);
    expect(step.props.numberOfLines).toBeUndefined();
  });
});
