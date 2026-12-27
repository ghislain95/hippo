// The pile of « À lire » (RG-100, today-pile design D2 to D4), on the app's real routes, a real copy and a
// real queue; every title is fictitious. How a card goes off and how the pile fans out: the brick
// (`ui/motion/CardDeck.test.tsx`) and `pileMotion.test.tsx`.
import { within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { pressUndo, toastText } from '@/features/edition/__fixtures__/edition';
import { anAnalysedItem, techArticleFiche } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { aCategory, aContentType, anItem } from '@/features/offline/__fixtures__/builders';
import { TEST_SERVER_URL } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  allTexts,
  categoryIconIn,
  endOpening,
  goBack,
  inTab,
  press,
  pressTab,
  renderApp,
  settle,
  styleOf,
  textOf,
} from '@/testing/renderApp';
import { INK, INK_FADE, ON_PICTURE } from '@/ui/onPicture';
import tokens from '@/ui/theme/tokens.json';

import {
  buttonUnder,
  cardOf,
  frontTitle,
  hidden,
  items,
  pileTitles,
  placeShown,
  pressNext,
  queued,
  readingTitles,
  touch,
  unanswered,
  wordsUnder,
} from './__fixtures__/reading';

const today = () => inTab('today');
const picture = (title: string) => within(cardOf(title)).getByTestId('cover-card-picture', hidden);
const image = (title: string) => within(cardOf(title)).getByTestId('cover-image', hidden);
/** The card in front, and its place. */
const inFront = () => [frontTitle(), placeShown()];

beforeEach(async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('The pile of « À lire » is gone through without an action', () => {
  test('« Suivante » passes a card and writes nothing', async () => {
    const app = await renderApp({ content: { items: items(3) }, ...unanswered });
    expect(inFront()).toEqual(['Élément 1', '1 sur 3']);

    await pressNext();

    expect(inFront()).toEqual(['Élément 2', '2 sur 3']);
    expect(await pileTitles()).toEqual(['Élément 2', 'Élément 3', 'Élément 1']);
    expect(toastText()).toBeNull();
    expect(await queued(app)).toEqual([]);
  });

  test('After the last card comes the first', async () => {
    await renderApp({ content: { items: items(2) }, ...unanswered });

    await pressNext();
    expect(inFront()).toEqual(['Élément 2', '2 sur 2']);
    await pressNext();

    expect(inFront()).toEqual(['Élément 1', '1 sur 2']);
  });

  test('One item alone has neither a place nor « Suivante »', async () => {
    await renderApp({ content: { items: items(1) }, ...unanswered });

    expect(wordsUnder('Élément 1')).toEqual(['Lu', 'Épingler']);
    expect(placeShown()).toBeNull();
    expect(today().queryByTestId('reading-next', hidden)).toBeNull();
    expect(cardOf('Élément 1').props.accessibilityValue?.text).toBeUndefined();
  });

  test('The card in front stays while another leaves the pile', async () => {
    const [first, ...others] = items(3);
    const app = await renderApp({ content: { items: [first!, ...others] } });
    await pressNext();

    await app.syncs({ items: [{ ...first!, read_status: 'read', read_progress: 1 }] });
    await settle();

    expect(inFront()).toEqual(['Élément 2', '1 sur 2']);
  });

  test('A newer item comes in front', async () => {
    const app = await renderApp({ content: { items: items(3) } });
    await pressNext();

    await app.syncs({
      items: [anItem({ title: 'Tout neuf', created_at: '2026-12-01T09:00:00Z' })],
    });
    await settle();

    expect(inFront()).toEqual(['Tout neuf', '1 sur 4']);
  });

  test('The next card is in front once a fiche is closed', async () => {
    const withFiche = items(3).map(({ title, created_at }) =>
      anAnalysedItem(techArticleFiche(), { title, created_at }),
    );
    await renderApp({ content: { items: withFiche }, ...unanswered });

    await press(cardOf('Élément 1'));
    await endOpening();
    await goBack();
    await settle();

    expect(inFront()).toEqual(['Élément 2', '1 sur 2']);
  });

  test("the card in front is still there when Aujourd'hui is shown again", async () => {
    await renderApp({ content: { items: items(3) }, ...unanswered });
    await pressNext();

    await pressTab('library');
    await pressTab('today');

    expect(inFront()).toEqual(['Élément 2', '2 sur 3']);
  });
});

describe('The next card of « À lire » is there at once', () => {
  test('The next card is in front once the first is read', async () => {
    const six = items(6);
    const app = await renderApp({ content: { items: six }, ...unanswered });
    const second = cardOf('Élément 2');
    expect(image('Élément 2').props.source.uri).toBe(`${TEST_SERVER_URL}/api/assets/C2`);

    await touch(buttonUnder('Élément 1', 'Lu'), 0);

    // At once, while the first one is on its way out: the very same card, drawn already.
    expect(inFront()).toEqual(['Élément 2', '1 sur 5']);
    expect(cardOf('Élément 2')).toBe(second);
    const frame = within(picture('Élément 2')).getByTestId('cover', hidden);
    expect(styleOf(frame)).toMatchObject({ position: 'absolute', left: 0, right: 0 });
    await settle(1_000);
    expect(toastText()).toBe('Lu.');
    expect(await pileTitles()).toEqual([2, 3, 4, 5, 6].map((n) => `Élément ${n}`));

    await touch(buttonUnder('Élément 2', 'Lu'));
    expect((await queued(app)).map(({ itemId }) => itemId)).toEqual([six[0]!.id, six[1]!.id]);
  });

  test('« Annuler » puts the card back in front', async () => {
    await renderApp({ content: { items: items(6) }, ...unanswered });
    await touch(buttonUnder('Élément 1', 'Lu'), 500);
    expect(inFront()).toEqual(['Élément 2', '1 sur 5']);

    await pressUndo();
    await settle();

    expect(inFront()).toEqual(['Élément 1', '1 sur 5']);
    expect(readingTitles()).toEqual(['Élément 1', 'Élément 2']);
  });
});

describe("The large cards of Aujourd'hui carry their title on their cover", () => {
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

  test('its foot says what the item is, as its label does', async () => {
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

    for (const title of ['Élément 1', 'Élément 2']) {
      if (frontTitle() !== title) {
        await pressNext();
      }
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
    expect(allTexts(picture('Élément 2')).map(textOf)).toEqual(['Élément 2']);
  });
});
