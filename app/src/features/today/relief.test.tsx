// Which surfaces of the app stand above the page (ink-relief, touch-and-depth design D2, D3, D6), on its
// real routes. What a finger does to them: `features/library/relief.test.tsx`; the shadow itself:
// `ui/relief.test.ts`.
import {
  advance,
  aroundEachTest,
  drawn,
  hidden,
  inTheme,
  showAt,
  today,
} from './scene/__fixtures__/scene';
import { sunAt } from './scene/moments';
import { everyItem, GAP, roomHosts, showWhole, wholeEdition } from './__fixtures__/thread';

import { screen } from 'expo-router/testing-library';
import type { BoxShadowValue } from 'react-native';
import { captureLink } from '@/features/capture/__fixtures__/sheet';
import { DAY } from '@/features/edition/__fixtures__/edition';
import { showShelves } from '@/features/classification/__fixtures__/shelves';
import { diveList, several, showDive } from '@/features/library/dive/__fixtures__/dive';
import {
  aCategory,
  aContentType,
  aFollow,
  anEdition,
  anItem,
  aShoppingLine,
  aTag,
  type Category,
} from '@/features/offline/__fixtures__/builders';
import {
  analysed,
  itemCard,
  rowTitles,
  showAll,
  showReview,
} from '@/features/review/__fixtures__/review';
import { blend } from '@/testing/blend';
import { statsAnswers } from '@/testing/fakeStats';
import { layersOf, levelOf, normal, raisedIn, surfaceAbove } from '@/testing/relief';
import {
  allTexts,
  drawAll,
  followLink,
  goBack,
  inTab,
  openList,
  press,
  renderApp,
  settle,
  shownBands,
  styleOf,
  textOf,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import * as covers from '@/features/covers/CoverImage';
import { contrast } from '@/ui/colour';
import { THREAD } from '@/ui/motion/thread';
import { castBy } from '@/ui/relief';
import { themeFor } from '@/ui/theme/theme';
import * as texts from '@/ui/ThemedText';

jest.mock('@/ui/ThemedText', () => {
  const actual = jest.requireActual<typeof texts>('@/ui/ThemedText');
  return { ...actual, ThemedText: jest.fn(actual.ThemedText) };
});
jest.mock('@/features/covers/CoverImage', () => {
  const actual = jest.requireActual<typeof covers>('@/features/covers/CoverImage');
  return { ...actual, CoverImage: jest.fn(actual.CoverImage) };
});

type Host = ReturnType<typeof screen.getByRole>;

aroundEachTest();

/** The name of a view that casts a shadow: its testID, else what VoiceOver says first. */
const nameOf = (host: Host) =>
  String(host.props.testID ?? host.props.accessibilityLabel ?? 'group').split(/, |\. /)[0]!;
/** What is seen to cast a shadow: the card in front of a pile has a second one, that a finger brings. */
const seenRaised = (root: Host = screen.root!) =>
  raisedIn(root).filter((host) => styleOf(host).opacity !== 0);
/** Every view of the app that casts a shadow, with its level. */
const relief = (root?: Host) => seenRaised(root).map((host) => [nameOf(host), levelOf(host)]);

/** Nine categories, the first with two of its own, types and tags. */
const nine = (): Category[] => [
  ...Array.from({ length: 9 }, (_, index) => aCategory(index + 1, `Rayon ${index + 1}`)),
  aCategory(10, 'Pain', { parent_id: 1 }),
  aCategory(11, 'Soupe', { parent_id: 1 }),
];
const library = () => ({
  items: [anItem({ title: 'Le pain au levain' })],
  categories: nine(),
  contentTypes: [aContentType('recipe', 'Recette')],
  tags: [aTag(1, 'four', 1)],
});

/** What the shelves of `library`, unfolded, raise from top to bottom. */
const TILES = (count: number) => Array<unknown>(count).fill(['category', 'card']);
const GROUPS = (count: number) => Array<unknown>(count).fill(['group', 'row']);
const SHELVES = [
  ...['À lire', 'En cours', 'Épinglés', 'À trier'].map((access) => [access, 'row']),
  ['group', 'row'],
  ...TILES(2),
  ['tile-panel', 'row'],
  ...TILES(7),
  // The types and the tags: what creates a category has no surface.
  ['group', 'row'],
];

/** Aujourd'hui with what is not always there: the budget reached, a capture to send, an edition read. */
async function showOthers(): Promise<void> {
  await renderApp({
    now: '2026-12-16T09:00:00+01:00',
    content: { items: [anItem()] },
    editions: [anEdition(DAY, { ...wholeEdition, read_at: '2026-12-16T06:30:00Z' })],
    follows: [aFollow({ title: 'Corval' })],
    stats: statsAnswers.stats({ budget_reached: true }),
    writes: (writes) => {
      writes.networkOff = true;
    },
  });
  await captureLink('https://example.com/a');
  // What it says once kept has left.
  await settle(10_000);
}

/** The shelves, on the tab of the library. */
const shelves = () => inTab('library').getByTestId('library-list');

/** « Courses »: two rows to buy, of two aisles, then one that is ticked. */
async function showShopping(): Promise<Host> {
  await renderApp({
    content: {},
    shopping: [
      aShoppingLine('Farine'),
      aShoppingLine('Carottes'),
      aShoppingLine('Lait', { ticked: true }),
    ],
  });
  await followLink('/shopping');
  return screen.getByTestId('shopping-list');
}

describe('Three levels of ink raise what opens on a page', () => {
  test('What opens on a page is raised at its level', async () => {
    await showWhole();
    expect(relief()).toEqual([
      // « Régler ta veille », an access.
      ['edition-tile', 'row'],
      // « Reprendre la lecture »: what holds a card that swipes casts its shadow.
      ['swipe-row', 'card'],
      // « À lire »: the next card, then the one in front.
      ...Array<unknown>(2).fill(['card-shadow', 'card']),
      ['forgotten-card', 'card'],
    ]);

    await showShelves({ content: library() });
    expect(relief(shelves())).toEqual(SHELVES);

    const stopped = { stopped_at: '2026-12-15T09:00:00Z', stopped_by: 'user' } as const;
    await renderApp({
      now: '2026-12-16T09:00:00+01:00',
      content: {},
      editions: [anEdition('2026-12-15'), anEdition('2026-12-14')],
      follows: [aFollow({ title: 'Corval' }), aFollow({ title: 'Lorme', ...stopped })],
    });
    await followLink('/follows');
    // « Suivies », then « Arrêtées ».
    expect(screen.getAllByTestId('follow-row')).toHaveLength(2);
    expect(relief(screen.getByTestId('follows-screen'))).toEqual([
      ['follow-row', 'card'],
      ['follow-row', 'card'],
    ]);
    await followLink('/editions');
    expect(screen.getAllByTestId('past-morning').length).toBeGreaterThan(0);
    expect(relief(screen.getByTestId('past-editions-screen'))).toEqual(GROUPS(1));

    // Two aisles, then what is ticked.
    expect(relief(await showShopping())).toEqual(GROUPS(3));
  });

  test('so are an edition that is read, the captures to send and the budget reached', async () => {
    await showOthers();

    expect(relief()).toEqual([
      ['Budget du mois atteint', 'row'],
      ['to-send', 'row'],
      [expect.stringMatching(/^Édition/), 'row'],
      ['edition-tile', 'row'],
      ['edition-tile', 'row'],
      ['card-shadow', 'card'],
    ]);
  });

  test('What is flat stays flat', async () => {
    // The events of the edition: lines written on the page.
    await showWhole();
    expect(relief(today().getByTestId('edition-view'))).toEqual([]);

    // What is above the page adds nothing to what is raised under it.
    const under = relief().length;
    for (const name of ['Réglages', 'Capturer']) {
      await press(today().getByRole('button', { name }));
      await settle();
      expect([name, relief().length]).toEqual([name, under]);
      await goBack();
    }

    // The cards of the review are raised (`features/review/held.test.tsx`), neither its list nor the
    // row of its categories (`features/review/CategoryDock.test.tsx`).
    await showReview(aReview({ items: analysed('02:00', '03:00', '04:00') }));
    expect(itemCard()).not.toBeNull();
    await showAll();
    expect(rowTitles()).toHaveLength(3);
    expect(relief(screen.getByTestId('review-screen'))).toEqual([]);

    await showDive({ content: { items: several(6, '2026-12-16T09:00:00') } });
    expect(relief(diveList())).toEqual([]);
  });
});

describe('Relief has a limit', () => {
  test('Each surface casts one shadow', async () => {
    await showWhole();
    const page = seenRaised();
    // One for the tile under the edition and one for each card, the two of « À lire » that are drawn.
    expect(page).toHaveLength(5);
    expect(page.map((host) => layersOf(host).length)).toEqual(Array(5).fill(1));

    await showShelves({ content: library() });
    const raised = raisedIn(shelves());
    expect(raised.map((host) => layersOf(host).length)).toEqual(SHELVES.map(() => 1));
    // None inside another one: iOS would draw both.
    for (const host of [...page, ...raised]) {
      expect(raisedIn(host)).toHaveLength(1);
    }
  });

  test('A long list casts one shadow a band', async () => {
    const month = (at: string, count: number) =>
      Array.from({ length: count }, (_, index) =>
        anItem({
          title: `Élément ${at} ${index}`,
          created_at: `${at}T${String(8 + (index % 12)).padStart(2, '0')}:00:00Z`,
        }),
      );
    await renderApp({
      now: '2026-12-16T09:00:00+01:00',
      content: {
        items: [...month('2026-12-15', 20), ...month('2026-11-10', 20), ...month('2025-06-10', 20)],
      },
    });
    await openList({ kind: 'all' });
    await drawAll();

    const rows = inTab('library').getAllByTestId('item-row', hidden);
    expect(rows).toHaveLength(60);
    const cast = rows.flatMap((row, index) => (levelOf(row) === null ? [] : [index]));
    expect(shownBands().map(({ items }) => items.length)).toEqual([20, 20, 20]);
    expect(cast).toEqual([19, 39, 59]);
    for (const index of cast) {
      const [shadow, ...others] = layersOf(rows[index]!);
      expect(others).toEqual([]);
      // It starts under the row above: nothing of it goes higher than its surface.
      const { offsetY, blurRadius, spreadDistance } = shadow!;
      expect(Number(offsetY) - Number(spreadDistance)).toBeGreaterThanOrEqual(Number(blurRadius));
    }
  });
});

describe('A shadow takes nothing from what is written', () => {
  type Level = 'row' | 'card';
  const LIGHTS = Array.from({ length: 1_440 }, (_, minute) =>
    sunAt(Date.parse('2026-12-07T00:00:00+01:00') + minute * 60_000),
  );
  /** How much of its ink a shadow has `below` points under its surface, at its darkest of the day. */
  const strengthAt = (level: Level, below: number) =>
    Math.max(
      ...[...LIGHTS, null].map((light) => {
        const cast = castBy(themeFor('light').shadows[level], light);
        const [y, blur, spread] = [cast.offsetY, cast.blurRadius, cast.spreadDistance].map(Number);
        // A blur is a normal curve around the edge, its deviation half of it (CSS).
        return 1 - normal((below - y! - spread!) / (blur! / 2));
      }),
    );
  /** What is seen of the page where a shadow has this part of its ink. */
  const under = (level: Level, scheme: 'light' | 'dark', strength = 1) => {
    const { colors, shadows } = themeFor(scheme);
    const { color } = shadows[level];
    const alpha = Number.parseInt(color.slice(7), 16) / 255;
    return blend(color.slice(0, 7), colors.background, alpha * strength);
  };

  test('What is written under a card is readable', async () => {
    // Right under a surface, wherever it is: the words of the two buttons, a title, a band, a note;
    // then their icons, the pin in `accent`.
    for (const scheme of ['light', 'dark'] as const) {
      const { text, textMuted, accent } = themeFor(scheme).colors;
      for (const level of ['row', 'card'] as const) {
        const darkest = under(level, scheme);
        for (const colour of [text, textMuted]) {
          expect(contrast(colour, darkest)).toBeGreaterThanOrEqual(4.5);
        }
        for (const colour of [textMuted, accent]) {
          expect(contrast(colour, darkest)).toBeGreaterThanOrEqual(3);
        }
      }
    }

    // A text in `accent` has less to spare: each one that follows a surface, as far as its screen puts it.
    const pages: [() => Promise<unknown>, RegExp[]][] = [
      [showWhole, [/^Tout voir/]],
      [() => showShelves({ content: library() }), [/^Organiser$/, /^Tout replier$/]],
      [showShopping, [/^Retirer les cochés$/]],
    ];
    for (const [show, written] of pages) {
      await show();
      for (const name of written) {
        const text = screen.getByText(name);
        expect([name, styleOf(text).color]).toEqual([name, themeFor('light').colors.accent]);
        const { surface, gap } = surfaceAbove(text);
        const level = levelOf(surface) as Level;
        for (const scheme of ['light', 'dark'] as const) {
          const there = under(level, scheme, strengthAt(level, gap));
          const read = contrast(themeFor(scheme).colors.accent, there);
          expect({ name, gap, readable: read >= 4.5 }).toEqual({ name, gap, readable: true });
        }
      }
    }
  });

  test('The thread passes under the shadows', async () => {
    await showWhole();

    expect(roomHosts().length).toBeGreaterThan(3);
    for (const room of roomHosts()) {
      expect(styleOf(room)).toMatchObject({ zIndex: -1, height: THREAD.height });
      // Ordered among the blocks around it, none of which is behind the page too.
      const around = room.parent!.children.filter(
        (child): child is Host => typeof child !== 'string' && child.props.testID !== GAP,
      );
      expect(around.length).toBeGreaterThan(0);
      expect(around.map((block) => styleOf(block).zIndex ?? 0)).toEqual(around.map(() => 0));
    }
  });
});

describe("On Aujourd'hui the shadows follow the sun", () => {
  /** What everything raised casts to the side and below, the same for all of a level. */
  const cast = (root?: Host) =>
    raisedIn(root ?? screen.root!).map((host) => {
      const [{ offsetX, offsetY, blurRadius }] = layersOf(host) as [BoxShadowValue];
      return [Number(offsetX), Number(offsetY), Number(blurRadius)] as const;
    });
  const sides = (root?: Host) => cast(root).map(([x]) => x);

  test('its cards and its groups are lit by the sun of its scene, in both themes', async () => {
    for (const scheme of ['light', 'dark'] as const) {
      const at: Record<string, ReturnType<typeof cast>> = {};
      inTheme(scheme);
      for (const time of ['06:00', '12:17', '18:30']) {
        await showAt(time, { content: { items: everyItem() } });
        at[time] = cast();
        expect(raisedIn(screen.root!).map((host) => levelOf(host, scheme))).toContain('card');
      }
      expect(at['06:00']!.length).toBeGreaterThan(4);
      expect(at['06:00']!.every(([x]) => x > 1)).toBe(true);
      expect(at['12:17']!.every(([x]) => Math.abs(x) < 1)).toBe(true);
      expect(at['18:30']!.every(([x]) => x < -1)).toBe(true);
    }
  });

  test('A minute draws only the shadows again', async () => {
    for (const show of [showWhole, showOthers]) {
      await show();
      const before = cast();
      expect(before.length).toBeGreaterThan(3);
      jest.mocked(texts.ThemedText).mockClear();
      jest.mocked(covers.CoverImage).mockClear();

      await advance(60_000);

      const after = cast();
      expect(after).toHaveLength(before.length);
      after.forEach((shadow, index) => expect(shadow).not.toEqual(before[index]));
      expect(jest.mocked(covers.CoverImage)).not.toHaveBeenCalled();
      // The scene alone, whose colours are those of the new minute.
      const inScene = allTexts(drawn('today-scene')).map(textOf);
      const again = jest.mocked(texts.ThemedText).mock.calls.map(([{ children }]) => children);
      expect(again.length).toBeGreaterThan(0);
      expect(again.filter((text) => !inScene.includes(String(text)))).toEqual([]);
    }
  });

  test('at night, while the moon stays where it is, a minute draws no shadow again', async () => {
    await showAt('22:00', { content: { items: everyItem() } });
    const shadows = () => raisedIn(screen.root!).map((host) => layersOf(host));
    const before = shadows();
    expect(before.length).toBeGreaterThan(4);

    await advance(60_000);

    // Not the same figures: the very same shadows, of a light that has not changed.
    const after = shadows();
    expect(after).toHaveLength(before.length);
    after.forEach((shadow, index) => expect(shadow).toBe(before[index]));
  });

  test('Other screens do not follow the sun', async () => {
    const seen = [];
    for (const time of ['06:00', '18:30']) {
      await showShelves({ content: library(), now: `2026-12-07T${time}:00+01:00` });
      expect(new Set(sides(shelves()))).toEqual(new Set([0]));
      seen.push(cast(shelves()));
    }
    expect(seen[0]).toEqual(seen[1]);
    expect(seen[0]).toHaveLength(SHELVES.length);
  });
});
