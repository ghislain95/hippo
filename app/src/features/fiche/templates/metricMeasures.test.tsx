// The metric equivalents of a recipe (RG-166, metric-measures), on the app's real routes: where the
// fiche and « Pas à pas » show them. What is converted is in `features/recipe`.
import { act, screen, within } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { anAnalysedItem, openFiche, recipeExample } from '@/features/fiche/__fixtures__/fiche';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { press, screenText, styleOf } from '@/testing/renderApp';
import { themeFor } from '@/ui/theme/theme';

const { colors } = themeFor('light');
const plain = (text: string) => text.replace(/\u00a0/g, ' ');

/** A recipe for two people. */
const openRecipe = (
  ingredients: readonly (readonly [quantity: string, name: string, note?: string])[],
  steps: string[] = [],
  servings = '2 personnes',
) =>
  openFiche([
    anAnalysedItem(
      {
        ...recipeExample(),
        ingredients: ingredients.map(([quantity, name, note = null]) => ({
          name,
          quantity,
          group: null,
          note,
        })),
        steps,
        servings,
      },
      { title: 'Une recette' },
    ),
  ]);

const template = () => within(screen.getByTestId('fiche-template'));
const fiche = () => plain(screenText(screen.getByTestId('fiche-template')));
const cooking = () => within(screen.getByTestId('step-mode'));
/** The box that holds an equivalent and the words of its ingredient. */
const lineOf = (metric: string) => template().getByText(metric).parent!;

const window = Dimensions.get('window');
const setFontScale = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale } }));

afterEach(async () => {
  await setFontScale(window.fontScale);
  await tearDown();
});

describe('An ingredient shows its metric equivalent', () => {
  test('An American recipe shows its grams', async () => {
    await openRecipe([
      ['2 tasses', 'farine'],
      ['4 oz', 'beurre doux'],
      ['1 lb', 'bœuf haché'],
    ]);
    await setFontScale(1);

    for (const [metric, written] of [
      ['≈ 240 g', '2 tasses'],
      ['≈ 115 g', '4 oz'],
      ['≈ 455 g', '1 lb'],
    ] as const) {
      expect(template().getByText(metric)).toBeVisible();
      expect(template().getByText(written)).toBeVisible();
      expect(styleOf(template().getByText(metric))).toMatchObject({ color: colors.textMuted });
      // At the right of the words.
      expect(styleOf(lineOf(metric)).flexDirection).toBe('row');
    }
  });

  test('A source that gives both measures is left alone', async () => {
    await openRecipe([
      ['2 tasses', 'farine', '250 g'],
      ['1 tasse (240 ml)', 'lait'],
    ]);

    expect(fiche()).toContain('2 tasses farine (250 g)');
    expect(fiche()).not.toContain('≈');
  });

  test('The equivalent goes under the name in very large text', async () => {
    await openRecipe([['2 tasses', 'farine']]);
    await setFontScale(2);

    expect(template().getByText('≈ 240 g')).toBeVisible();
    expect(styleOf(lineOf('≈ 240 g')).flexDirection).toBeUndefined();
  });

  test('VoiceOver reads the equivalent', async () => {
    await openRecipe([['2 tasses', 'farine']]);

    expect(template().getByLabelText('environ 240 g')).toBeVisible();
  });

  test('The equivalent follows the portions', async () => {
    await openRecipe([['1 tasse', 'lait']], [], '8 personnes');

    await press(template().getByRole('button', { name: 'Plus de portions' }));

    // An eighth more is not shown by the cup, and is by its equivalent.
    expect(fiche()).toContain('1 tasse lait');
    expect(template().getByText('≈ 270 ml')).toBeVisible();
  });
});

describe('A step shows its equivalents in parentheses', () => {
  test('an equivalent is muted beside the text of the step', async () => {
    await openRecipe([['4 oz', 'beurre']], ['Fondre **4 oz** de beurre.']);

    expect(fiche()).toContain('Fondre 4 oz (≈ 115 g) de beurre.');
    expect(styleOf(template().getByText(/^\(≈\s115\sg\)$/))).toMatchObject({
      color: colors.textMuted,
      fontWeight: '400',
    });
  });

  test('An equivalent is not said to be recalculated', async () => {
    await openRecipe([['4 oz', 'beurre']], ['Cuire à 350 °F.']);

    await press(template().getByRole('button', { name: 'Plus de portions' }));

    expect(template().getByLabelText('Cuire à 350 °F (environ 175 °C).')).toBeVisible();
  });

  test('Pas à pas shows the same equivalents', async () => {
    await openRecipe([['4 oz', 'beurre']], ['Fondre 4 oz de beurre.']);

    await press(template().getByRole('button', { name: 'Suivre la recette pas à pas' }));
    await press(cooking().getByRole('button', { name: 'Suivante' }));

    const page = plain(screenText(screen.getByTestId('step-mode')));
    expect(page).toContain('Fondre 4 oz (≈ 115 g) de beurre.');
    expect(page).toMatch(/Dans cette étape[^]*4 oz beurre\n4 oz\n≈ 115 g/);
  });
});
