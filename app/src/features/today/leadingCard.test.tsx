// The first card of « À lire », large (today, today-scene design D7, D11), on the app's real routes
// and a real copy. The mock of Reanimated draws an animation as the style it was given.
import { within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { pressUndo } from '@/features/edition/__fixtures__/edition';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { aCategory, aContentType } from '@/features/offline/__fixtures__/builders';
import { TEST_SERVER_URL } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  allTexts,
  categoryIconIn,
  chooseInMenu,
  renderApp,
  settle,
  styleOf,
  textOf,
} from '@/testing/renderApp';
import { INK, INK_FADE, ON_PICTURE } from '@/ui/onPicture';
import tokens from '@/ui/theme/tokens.json';

import {
  buttonsRow,
  cardOf,
  hidden,
  items,
  readingTitles,
  shapes,
  unanswered,
  wordsUnder,
} from './__fixtures__/reading';

const picture = (title: string) => within(cardOf(title)).getByTestId('cover-card-picture', hidden);
const image = (title: string) => within(cardOf(title)).getByTestId('cover-image', hidden);
/** What brings the picture of this card in; null when it is simply there. */
const pictureEntrance = (title: string) =>
  within(cardOf(title)).queryByTestId('cover-card-appears', hidden);

/** The views of a card and the styles they have, whatever its item says. */
const drawing = (title: string) =>
  cardOf(title)
    .queryAll(() => true)
    .map((node) => ({ type: node.type, style: styleOf(node) }));

/** Every view from `element` up to its card, whose style would hide or move it for a while. */
function animatedAround(element: ReturnType<typeof cardOf>, end: ReturnType<typeof cardOf>) {
  const found: unknown[] = [];
  for (let view: typeof element | null = element; view !== null && view !== end;) {
    const { animationName, opacity } = styleOf(view);
    if (animationName !== undefined || (opacity !== undefined && opacity !== 1)) {
      found.push({ animationName, opacity });
    }
    view = view.parent;
  }
  return found;
}

beforeEach(async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('The first card of « À lire » leads', () => {
  test('The first card is large, the others are not', async () => {
    await renderApp({ content: { items: items(6) }, ...unanswered });

    expect(readingTitles()).toEqual([1, 2, 3, 4, 5].map((n) => `Élément ${n}`));
    expect(shapes()).toEqual(['large', 'beside', 'beside', 'beside', 'beside']);
    expect(image('Élément 1').props.source.uri).toBe(`${TEST_SERVER_URL}/api/assets/C1`);
    // Over the whole of the picture, which is as wide as the card; the title is on it.
    const frame = within(picture('Élément 1')).getByTestId('cover', hidden);
    expect(styleOf(frame)).toMatchObject({ position: 'absolute', left: 0, right: 0 });
    expect(styleOf(picture('Élément 1'))).not.toHaveProperty('width');
    expect(within(picture('Élément 1')).getByText('Élément 1')).toBeVisible();
    for (const title of readingTitles()) {
      expect(wordsUnder(title)).toEqual(['Lu', 'Épingler']);
    }
  });

  test('its title is in ivory on the ink, a size smaller than that of the card to resume', async () => {
    await renderApp({ content: { items: items(1) }, ...unanswered });

    const title = within(cardOf('Élément 1')).getByText('Élément 1');
    expect(styleOf(title)).toMatchObject({
      color: ON_PICTURE,
      fontFamily: tokens.fonts.title,
      fontSize: tokens.titleSizes.body,
    });
    expect(title.props.numberOfLines).toBe(3);
    expect(styleOf(title.parent!).backgroundColor).toBe(INK);
    // Nothing above it: the title of the block says why the item is here.
    expect(allTexts(picture('Élément 1')).map(textOf)).toEqual(['Élément 1']);
    // Three lines of it and the fade hold in the picture, which keeps its height from one item to
    // the next.
    const { minHeight } = styleOf(picture('Élément 1'));
    const fade = within(picture('Élément 1')).getByTestId('cover-card-fade', hidden);
    expect(styleOf(fade).backgroundImage).toBe(INK_FADE);
    expect(minHeight).toBe(160);
    const lines = 3 * Number(styleOf(title).lineHeight);
    const { paddingBottom } = styleOf(title.parent!);
    expect(Number(styleOf(fade).height) + lines + Number(paddingBottom)).toBeLessThanOrEqual(160);
  });

  test('its foot says what a card says, and its label did not change', async () => {
    const [first, second] = items(2, {
      category_id: 2,
      content_type: 'tutorial',
      site_name: 'spring.io',
      reading_minutes: 8,
      is_pinned: true,
      is_private: true,
      status: 'failed',
    });
    await renderApp({
      content: {
        items: [first!, second!],
        categories: [aCategory(1, 'Dev'), aCategory(2, 'Java', { parent_id: 1 })],
        contentTypes: [aContentType('tutorial', 'Tutoriel')],
      },
      ...unanswered,
    });

    expect(shapes()).toEqual(['large', 'beside']);
    for (const title of readingTitles()) {
      const card = within(cardOf(title));
      expect(card.getByText('Dev › Java').props.numberOfLines).toBeUndefined();
      expect(card.getByText('spring.io · Tutoriel · 8\u00a0min')).toBeVisible();
      expect(card.getByText('Échec')).toBeVisible();
      expect(card.getByLabelText('Épinglé')).toBeVisible();
      expect(card.getByLabelText('Privé')).toBeVisible();
      expect(categoryIconIn(cardOf(title))).not.toBeNull();
      expect(cardOf(title).props.accessibilityLabel).toBe(
        `${title}, Dev › Java, Lien, spring.io, Tutoriel, 8 min, échec, épinglé, privé`,
      );
    }
    // Under the picture, not on it.
    expect(allTexts(picture('Élément 1')).map(textOf)).toEqual(['Élément 1']);
  });

  test('The next card leads once the first is read', async () => {
    await renderApp({ content: { items: items(6) }, ...unanswered });
    const second = cardOf('Élément 2');

    await chooseInMenu('Élément 1', 'Marquer comme lu');

    expect(readingTitles()).toEqual([2, 3, 4, 5, 6].map((n) => `Élément ${n}`));
    expect(shapes()).toEqual(['large', 'beside', 'beside', 'beside', 'beside']);
    // The same button, drawn otherwise: its swipe and the focus of VoiceOver are kept.
    expect(cardOf('Élément 2')).toBe(second);
  });

  test('« Annuler » gives its place back to the first card', async () => {
    await renderApp({ content: { items: items(3) }, ...unanswered });
    await chooseInMenu('Élément 1', 'Marquer comme lu');
    expect(shapes()).toEqual(['large', 'beside']);

    await pressUndo();
    await settle();

    expect(readingTitles()).toEqual(['Élément 1', 'Élément 2', 'Élément 3']);
    expect(shapes()).toEqual(['large', 'beside', 'beside']);
    // It leads at once, as at the opening.
    expect(pictureEntrance('Élément 1')).toBeNull();
  });

  test('Only the picture of the new first card fades in', async () => {
    await renderApp({ content: { items: items(3) }, ...unanswered });
    expect(pictureEntrance('Élément 1')).toBeNull();

    await chooseInMenu('Élément 1', 'Marquer comme lu');

    const entrance = pictureEntrance('Élément 2')!;
    expect(styleOf(entrance)).toMatchObject({
      animationName: { from: { opacity: 0 }, to: { opacity: 1 } },
      animationDuration: 160,
      animationDelay: 0,
    });
    // By its opacity alone, over the whole of the picture, and nothing else is in it.
    expect(JSON.stringify(styleOf(entrance).animationName)).not.toContain('transform');
    expect(styleOf(entrance)).toMatchObject({ position: 'absolute', top: 0, bottom: 0 });
    expect(entrance.children).toEqual([within(entrance).getByTestId('cover', hidden)]);
    const card = cardOf('Élément 2');
    expect(animatedAround(within(card).getByText('Élément 2'), card)).toEqual([]);
    expect(animatedAround(buttonsRow('Élément 2')!, card.parent!)).toEqual([]);

    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await renderApp({ content: { items: items(3) }, ...unanswered });
    await chooseInMenu('Élément 1', 'Marquer comme lu');

    expect(shapes()).toEqual(['large', 'beside']);
    expect(pictureEntrance('Élément 2')).toBeNull();
    expect(wordsUnder('Élément 2')).toEqual(['Lu', 'Épingler']);
  });

  test('at the accessibility sizes no card leads', async () => {
    const site = { site_name: 'spring.io' };
    await renderApp({ content: { items: items(3, site) }, ...unanswered });
    for (const scale of [1.786, 3.571]) {
      await setFontScale(scale);

      expect(shapes()).toEqual(['no picture', 'no picture', 'no picture']);
      for (const title of readingTitles()) {
        expect(within(cardOf(title)).getByText(title).props.numberOfLines).toBeUndefined();
        // The first has the very shape of the others, not the one of the card to resume.
        expect(drawing(title)).toEqual(drawing('Élément 3'));
      }
    }
  });
});
