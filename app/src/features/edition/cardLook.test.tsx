// What the cards of an edition look like (story-screen, ink-drawings, news-cards design D8, D11): the
// colour of each section, its curves, and the mascot at the foot of an event and at the end. What moves
// is in `cardMotion.test.tsx`. On the app's real routes and a real copy; every title is fictitious.
import { useColorScheme } from 'react-native';
import { fireEvent, screen, within } from 'expo-router/testing-library';

import { anEdition } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { turnTo } from '@/testing/cards';
import { allTexts, goBack, press, settle, styleOf, textOf } from '@/testing/renderApp';
import { mascotPoses } from '@/ui/art/mascotPoses';
import { contrast } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import {
  aStory,
  DAY,
  setFontScale,
  showEdition,
  stories,
  story,
  top,
} from './__fixtures__/edition';
import { shownTitle } from './__fixtures__/story';

type MascotModule = typeof import('@/ui/art/Mascot');
/** Each pose drawn, in order: the last card is gone as soon as it is finished. */
const mockPoses: string[] = [];
jest.mock('@/ui/art/Mascot', () => {
  const actual = jest.requireActual<MascotModule>('@/ui/art/Mascot');
  return {
    ...actual,
    Mascot: (props: Parameters<MascotModule['Mascot']>[0]) => {
      mockPoses.push(props.pose);
      return actual.Mascot(props);
    },
  };
});

const YESTERDAY = '2026-12-15';
const READ_AT = '2026-12-16T05:50:00Z';
const IVORY = tokens.colors.dark.text;
const [TEAL, INK, SLATE] = ['#2F6F6D', '#1C232B', '#53616B'];
const hidden = { includeHiddenElements: true };

type Card = ReturnType<typeof within>;
/** The card at `place`, from 1, whether it is in front or beside. */
const cardAt = (place: number): Card =>
  within(top().getAllByTestId('story-place', hidden)[place - 1]!);
const drawn = (card: Card, testID: string) => card.queryByTestId(testID, hidden);
const drawings = (card: Card) =>
  ['story-curves', 'ink-pattern', 'card-foot', 'mascot'].map((id) => drawn(card, id) !== null);

/** The pose of the mascot of a card; null without it. */
function poseOn(card: Card): string | null {
  const drawing = drawn(card, 'mascot-drawing');
  return drawing === null
    ? null
    : Object.entries(mascotPoses).find(([, { images }]) =>
        Object.values(images).includes(drawing.props.source),
      )![0];
}

/** « Tu suis » with one step, an event of « Actualités » and one of « Ta veille ». */
const threeSections = () =>
  anEdition(DAY, {
    followed: [
      aStory('Suite', {
        follow: { id: '01JFOLLOW00000000000000001', since: '2026-12-14', previous: null },
      }),
    ],
    general: [aStory('Actualité', { importance: 'major' })],
    tech: [aStory('Outil', { topic: 'Expo' })],
  });

beforeEach(async () => {
  // That of jest is an accessibility one.
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale(1);
  jest.mocked(useColorScheme).mockReturnValue('light');
  jest.restoreAllMocks();
  await tearDown();
});

describe('A card wears the colour of its section', () => {
  test.each(['light', 'dark'] as const)(
    'Each section has its colour, and its title is readable: %s',
    async (scheme) => {
      jest.mocked(useColorScheme).mockReturnValue(scheme);
      await showEdition([threeSections()]);
      await press(story('Suite'));
      await settle(1_500);

      const heads = [];
      for (const place of [1, 2, 3]) {
        await turnTo(place);
        const head = within(drawn(cardAt(place), 'story-head')!);
        const ground = String(styleOf(drawn(cardAt(place), 'story-head')!).backgroundColor);
        const texts = allTexts(drawn(cardAt(place), 'story-head')!);
        heads.push([ground, ...texts.map(textOf)]);
        for (const text of texts) {
          expect(styleOf(text).color).toBe(IVORY);
        }
        expect(contrast(IVORY, ground)).toBeGreaterThanOrEqual(4.5);
        // The curves are of the same ivory: none lies under a text.
        const curves = head.getByTestId('story-curves', hidden);
        expect(styleOf(curves).overflow).toBe('hidden');
        expect(allTexts(curves)).toEqual([]);
        expect(styleOf(head.getByTestId('ink-pattern-image', hidden)).tintColor).toBe(IVORY);
        expect(head.getByTestId('ink-line', hidden)).toBeTruthy();
        expect(styleOf(head.getByTestId('ink-line-below', hidden)).tintColor).toBe(
          tokens.colors[scheme].surface,
        );
      }

      expect(heads.map(([ground]) => ground)).toEqual([TEAL, INK, SLATE]);
      expect(heads.map((head) => head.at(-1))).toEqual(['Suite', 'Actualité', 'Outil']);
      // Its word says it, without its colour.
      expect(heads[1]).toContain('Majeur');
      // Nothing is asked of the network.
      for (const { props } of screen.root!.queryAll((one) => one.props.source !== undefined)) {
        expect((props.source as { uri?: string }).uri).toBeUndefined();
      }
    },
  );

  test('a card too far to be drawn whole keeps the colour of its head', async () => {
    await showEdition({ general: stories(4), tech: stories(2, 'Outil') });
    await press(story('Actualité 1'));
    await settle(1_500);

    const grounds = [1, 2, 3, 4, 5, 6].map((place) => {
      const ground = drawn(cardAt(place), 'card-ground');
      return ground === null ? null : styleOf(ground).backgroundColor;
    });
    // What scrolls would let it show under the text.
    expect(grounds).toEqual([null, null, INK, INK, SLATE, SLATE]);
  });

  test('The event that leads keeps its curves', async () => {
    await showEdition({ general: stories(2) });
    const curvesOf = (root: Card) => {
      const { source, style } = root.getByTestId('ink-pattern-image', hidden).props;
      return { source, style };
    };
    const onLine = curvesOf(within(story('Actualité 1')));
    const band = styleOf(within(story('Actualité 1')).getByTestId('lead-band', hidden));

    await press(story('Actualité 1'));

    expect(curvesOf(cardAt(1))).toEqual(onLine);
    expect(styleOf(drawn(cardAt(1), 'story-curves')!).aspectRatio).toBe(band.aspectRatio);
    expect(styleOf(drawn(cardAt(1), 'story-head')!).backgroundColor).toBe(band.backgroundColor);
  });

  test('At the largest texts the card is its text', async () => {
    const title = 'Un titre que rien ne coupe, même quand il est long et que le texte est grand';
    await showEdition({ general: [aStory(title)] });
    await press(story(title));
    expect(drawings(cardAt(1))).toEqual([true, true, true, true]);
    const written = () => within(drawn(cardAt(1), 'story-head')!).getByText(title);
    expect(styleOf(written()).fontSize).toBe(tokens.titleSizes.heading);

    for (const scale of [1.786, 3.571]) {
      await setFontScale(scale);

      expect(drawings(cardAt(1))).toEqual([false, false, false, false]);
      expect(shownTitle()).toBe(title);
      expect(written().props.numberOfLines).toBeUndefined();
      expect(styleOf(written()).color).toBe(IVORY);
      // iOS would cut in two a word wider than its line.
      expect(styleOf(written()).fontSize).toBe(tokens.titleSizes.subheading);
    }
  });
});

describe('The mascot keeps to a few places', () => {
  test('The mascot reads at the foot of an event and sleeps at the end', async () => {
    const edition = anEdition(DAY, { general: stories(2) });
    await showEdition([edition]);
    await press(story('Actualité 1'));
    await settle(1_500);
    expect(poseOn(cardAt(1))).toBe('reading');
    // Under all that is written on the card.
    const parts = drawn(cardAt(1), 'story-screen')!.queryAll(({ props }) =>
      ['media-list', 'card-foot'].includes(String(props.testID)),
    );
    expect(parts.map(({ props }) => props.testID)).toEqual(['media-list', 'card-foot']);

    await turnTo(3);
    expect(poseOn(cardAt(3))).toBe('reading');
    // It falls asleep at the touch, while the screen closes.
    mockPoses.length = 0;
    await fireEvent.press(top().getByRole('button', { name: "J'ai terminé" }));
    expect(top().queryByTestId('end-card')).toBeNull();
    expect(mockPoses).toContain('asleep');
    await tearDown();

    await showEdition([
      { ...edition, read_at: READ_AT },
      anEdition(YESTERDAY, { general: stories(1, 'Hier') }),
    ]);
    await press(top().getByRole('button', { name: 'Édition du matin lue' }));
    await press(story('Actualité 1'));
    await settle(1_500);
    expect(poseOn(cardAt(1))).toBe('reading');
    await turnTo(3);
    expect(poseOn(cardAt(3))).toBe('asleep');
    await goBack();
  });

  test('The cards at the largest texts have no mascot', async () => {
    await showEdition({ general: stories(1) });
    await press(story('Actualité 1'));
    await settle(1_500);
    await setFontScale(1.786);

    expect(drawings(cardAt(1)).at(-1)).toBe(false);
    expect(top().getByRole('button', { name: /^Garder/ })).toBeVisible();
    await turnTo(2);
    expect(poseOn(cardAt(2))).toBeNull();
    expect(shownTitle()).toBe("C'est tout pour ce matin");
    expect(top().getByText('Prochaine édition vers 6\u00a0h\u00a015.')).toBeVisible();
    expect(top().getByRole('button', { name: "J'ai terminé" })).toBeVisible();
  });
});
