// The ways out of the edition (edition-screen, today-pile design D8), on the app's real routes. When each
// is there, and what it opens: `EditionBlock.test.tsx`, `followed.test.tsx`.
import { screen } from 'expo-router/testing-library';

import { setFontScale, setPhone } from '@/features/library/__fixtures__/entries';
import { aFollow, anEdition } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { styleOf, textOf, within } from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import { DAY, showEdition, stories, today } from './__fixtures__/edition';

afterEach(async () => {
  await setFontScale();
  await tearDown();
});

/** An edition, another morning, and three active follows. */
const showAll = () =>
  showEdition([anEdition(DAY, { general: stories(1) }), anEdition('2026-12-15')], {
    follows: [aFollow(), aFollow(), aFollow()],
  });
const tiles = () => today().getAllByTestId('edition-tile');
const written = () =>
  tiles().map((tile) =>
    within(tile)
      .getAllByText(/.+/)
      .map((text) => textOf(text)),
  );

describe('The ways out of the edition are tiles', () => {
  test('Three tiles are side by side', async () => {
    await setPhone(402);
    await showAll();

    expect(written()).toEqual([
      ['3', 'Nouvelles suivies'],
      ['Matins précédents'],
      ['Régler ta veille'],
    ]);
    // A row gives its highest tile's height to the others.
    const { flexDirection, alignItems } = styleOf(today().getByTestId('edition-tiles'));
    expect({ flexDirection, alignItems }).toEqual({ flexDirection: 'row', alignItems: undefined });
    for (const tile of tiles()) {
      expect(styleOf(tile)).toMatchObject({ flexBasis: 0, flexGrow: 1 });
      expect(Number(styleOf(tile).minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
    }
  });

  test('they are one under the other as soon as a name would be cut', async () => {
    await setPhone(375, 1.24);
    await showAll();

    expect(styleOf(today().getByTestId('edition-tiles')).flexDirection).toBe('column');
  });

  test('A tile alone takes the whole width', async () => {
    await setPhone(402);
    await showEdition({ general: stories(1) });

    expect(written()).toEqual([['Régler ta veille']]);
    expect(styleOf(tiles()[0]!)).toMatchObject({ flexBasis: 0, flexGrow: 1 });
  });

  test('The tiles are one under the other at the largest texts', async () => {
    await setPhone(402, 3.1);
    await showAll();

    expect(styleOf(today().getByTestId('edition-tiles')).flexDirection).toBe('column');
    expect(written()).toEqual([
      ['Nouvelles suivies', '3'],
      ['Matins précédents'],
      ['Régler ta veille'],
    ]);
    for (const tile of tiles()) {
      for (const text of within(tile).getAllByText(/.+/)) {
        expect(text.props.numberOfLines).toBeUndefined();
      }
    }
  });

  test('each is one button for VoiceOver, its icon and its number in its name', async () => {
    await showAll();

    for (const name of ['Nouvelles suivies · 3', 'Matins précédents', 'Régler ta veille']) {
      expect(screen.getByRole('button', { name })).toBeVisible();
    }
  });
});
