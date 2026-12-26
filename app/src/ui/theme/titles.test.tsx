// Which text of which screen is a title, on the app's real routes (art-direction design D5).
import { act, screen } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { aStory, showEdition } from '@/features/edition/__fixtures__/edition';
import { anAnalysedItem, openFiche, techArticleFiche } from '@/features/fiche/__fixtures__/fiche';
import { aCategory, anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { showReview } from '@/features/review/__fixtures__/review';
import {
  allTexts,
  inTab,
  press,
  pressTab,
  readTexts,
  renderApp,
  styleOf,
  textOf,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';

const FONT = 'Instrument Serif';

const window = Dimensions.get('window');
const setFontScale = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale } }));

beforeEach(() => setFontScale(1));

afterEach(async () => {
  await setFontScale(window.fontScale);
  jest.restoreAllMocks();
  await tearDown();
});

/** The texts drawn in the title font on a screen, in order; every other one is in the iPhone's. */
function titlesOf(testID: string): string[] {
  const texts = readTexts(screen.getByTestId(testID));
  type Read = (typeof texts)[number];
  // A sentence whose number turns is a row of words, all written alike.
  const fontOf = (text: Read): unknown => {
    const [font, ...others] = new Set(
      (text.type === 'Text' ? [text] : allTexts(text)).map((word) => styleOf(word).fontFamily),
    );
    expect(others).toEqual([]);
    return font;
  };
  const isTitle = (text: Read) => fontOf(text) === FONT;
  const others = texts.filter((text) => !isTitle(text));
  expect(others.length).toBeGreaterThan(0);
  for (const text of others) {
    // Code alone has a family of its own.
    expect([undefined, 'Menlo']).toContain(fontOf(text));
  }
  return texts.filter(isTitle).map(textOf);
}

/** What the native bar of this title asks iOS for. */
function barOf(title: string): Record<string, unknown> {
  const bars =
    screen.root?.queryAll(
      (node) => node.type === 'RNSScreenStackHeaderConfig' && node.props.title === title,
    ) ?? [];
  expect(bars).toHaveLength(1);
  return { ...bars[0]?.props };
}

describe('Titles are in the title font', () => {
  test('Titles and texts have each their font', async () => {
    await showEdition(
      { general: [aStory('Arvenel vote son budget')], tech: [aStory('Brumal 5.0 est sorti')] },
      {
        content: {
          items: [
            anItem({ title: 'Tarte tatin', created_at: '2026-12-02T09:00:00Z' }),
            anItem({ title: 'Pain perdu', created_at: '2026-12-01T09:00:00Z' }),
          ],
        },
      },
    );
    expect(titlesOf('today-screen')).toEqual([
      'Mercredi 16 décembre',
      "L'édition du matin",
      'Actualités',
      'Arvenel vote son budget',
      'Ta veille',
      'Brumal 5.0 est sorti',
      "C'est tout pour ce matin",
      'À lire',
      // The first card is large; « Pain perdu », on the next one, is a text.
      'Tarte tatin',
    ]);
    expect(inTab('today').getByText('Pain perdu')).toBeVisible();
    for (const title of ["Aujourd'hui", 'Bibliothèque']) {
      expect(barOf(title)).toMatchObject({ titleFontFamily: FONT });
    }

    await renderApp({
      content: { categories: [aCategory(1, 'Dev')], items: [anItem({ category_id: 1 })] },
    });
    await pressTab('library');
    // The name of a category on its tile, not its number; the sentence of the sea, its number too.
    expect(titlesOf('library-list')).toEqual(['Catégories', 'Dev', '1 chose dort là-dessous.']);

    await openFiche([anAnalysedItem(techArticleFiche(), { title: 'Un article fictif' })]);
    expect(titlesOf('fiche-scroll')).toEqual([
      'Un article fictif',
      'Ce qui change',
      'Activer les virtual threads',
      'Pièges',
      'Liens',
      'Noté par toi',
      "L'original",
    ]);

    await showReview(aReview({ items: [anItem({ title: 'Tarte tatin' })] }));
    expect(titlesOf('review-screen')).toEqual(['Tarte tatin']);

    await renderApp({ content: {} });
    expect(titlesOf('today-screen')).toEqual(['Jeudi 3 décembre', 'Rien à lire']);

    // A sheet, on the stack above the tabs.
    await press(inTab('today').getByRole('button', { name: 'Réglages' }));
    expect(barOf('Réglages')).toMatchObject({ titleFontFamily: FONT, titleFontSize: 22 });
  });

  test('The large title of a tab follows the text size', async () => {
    await renderApp({ content: {} });

    // The standard size of iOS, its largest standard one, its largest accessibility one.
    for (const [scale, points] of [
      [1, 44],
      [1.353, 52],
      [3.571, 78],
    ] as const) {
      await setFontScale(scale);
      expect(barOf('Bibliothèque')).toMatchObject({
        largeTitle: true,
        largeTitleFontFamily: FONT,
        largeTitleFontSize: points,
        largeTitleFontWeight: '700',
      });
    }
  });
});
