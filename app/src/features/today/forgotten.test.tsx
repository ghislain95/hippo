// The item that comes back up at the bottom of Aujourd'hui (RG-151, today-scene design D8), on the
// app's real routes and a real copy. Which item is drawn is proven in
// `features/offline/queries.forgotten.test.ts`, its entrance in `scene/motion.test.tsx`.
import { act, fireEvent, within } from 'expo-router/testing-library';

import { hidden } from '@/features/covers/__fixtures__/picture';
import { anAnalysedItem, genericExample } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import {
  aCategory,
  aContentType,
  aCover,
  anItem,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  actionsOf,
  allTexts,
  goBack,
  inTab,
  press,
  renderApp,
  settle,
  shownTab,
  styleOf,
  textOf,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import { offsetOf, startSwipe } from '@/testing/swipe';
import tokens from '@/ui/theme/tokens.json';

import { pileTitles, queued } from './__fixtures__/reading';

const NOW = '2026-12-16T09:00:00+01:00';
const DAY_MS = 86_400_000;
const HEADING = 'Remonté à la surface';
const pressEvent = { stopPropagation: () => undefined, nativeEvent: {} };

/** An item with a fiche, captured `days` days before now. */
const captured = (days: number, overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), {
    title: `Élément de ${days} jours`,
    created_at: new Date(Date.parse(NOW) - days * DAY_MS).toISOString(),
    ...overrides,
  });
/** The five of « À lire ». */
const recent = () => [1, 2, 3, 4, 5].map((days) => captured(days));

/** The server answers neither the syncs nor the writes. */
const unanswered: Pick<AppOptions, 'server' | 'writes'> = {
  server: (server) => {
    server.fallback = () => answers.noAnswer();
  },
  writes: (writes) => {
    writes.networkOff = true;
  },
};

const show = (items: Item[], options: AppOptions = {}): Promise<App> =>
  renderApp({ now: NOW, content: { items }, ...unanswered, ...options });

const today = () => inTab('today');
const card = () => today().getByTestId('forgotten-card');
const label = () => String(card().props.accessibilityLabel);
const shownTitle = () => label().split(', ')[0];

beforeEach(() => setFontScale(1));

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('An item forgotten comes back up', () => {
  test('An old item comes back up', async () => {
    await show([...recent(), captured(61, { title: 'Le vocabulaire des nuages' })]);

    expect(today().getByRole('header', { name: HEADING })).toBeVisible();
    expect(within(card()).getByText('Le vocabulaire des nuages')).toBeVisible();
    expect(within(card()).getByText('Capturé il y a 2 mois, toujours à lire')).toBeVisible();
    expect(within(card()).getByText(/4.min$/)).toBeVisible();
    // The last of the screen.
    expect(allTexts(today().getByTestId('today-screen')).at(-1)).toBe(allTexts(card()).at(-1));

    await press(card());

    expect(today().getByRole('header', { name: 'Le vocabulaire des nuages' })).toBeVisible();
    expect(shownTab()).toBe('today');
  });

  test('without any, neither the block nor its title is there', async () => {
    // As many as « À lire » shows, all old enough.
    await show([40, 41, 42].map((days) => captured(days)));

    expect(await pileTitles()).toHaveLength(3);
    expect(today().queryByTestId('today-forgotten', hidden)).toBeNull();
    expect(today().queryByText(HEADING, hidden)).toBeNull();
  });

  test('An item opened gives its place', async () => {
    const olds = ['Élément de 40 jours', 'Élément de 50 jours'];
    await show([...recent(), captured(40), captured(50)]);
    const first = shownTitle()!;
    const other = olds.find((title) => title !== first);
    expect(olds).toContain(first);

    await press(card());
    await settle();
    await goBack();

    expect(shownTitle()).toBe(other);
    // Read, without a place to go back to: it is nowhere on the page.
    const pile = await pileTitles();
    expect(pile).toHaveLength(5);
    expect(pile).not.toContain(first);
    expect(today().queryByRole('button', { name: /^Reprendre la lecture/ })).toBeNull();
    expect(pile).not.toContain(other);

    await press(card());
    await settle();
    await goBack();
    expect(today().queryByTestId('forgotten-card', hidden)).toBeNull();
  });

  test('two presses in a row open its fiche once', async () => {
    const app = await show([...recent(), captured(40)]);
    const pressed = card();

    await act(async () => {
      pressed.props.onClick(pressEvent);
      pressed.props.onClick(pressEvent);
    });
    await settle(50);
    expect(app.pathname()).toMatch(/^\/item\//);
    await goBack();

    expect(app.pathname()).toBe('/');
  });

  test('a finger down while a sync brings another item does not press that one', async () => {
    const items = [captured(40), captured(50)];
    const app = await show([...recent(), ...items]);
    const before = shownTitle();
    const colour = () => styleOf(card()).backgroundColor;
    await fireEvent(card(), 'pressIn');
    expect(colour()).toBe(tokens.colors.light.border);

    // Deleted on the other iPhone.
    await app.syncs({ deletedItems: items.filter((i) => i.title === before).map((i) => i.id) });
    await settle();

    expect(shownTitle()).toBe(items.find((i) => i.title !== before)?.title);
    expect(colour()).toBe(tokens.colors.light.surface);
  });

  test('another day draws again while the app stays open', async () => {
    await show([...recent(), ...Array.from({ length: 20 }, (_, n) => captured(40 + n))]);
    const morning = shownTitle();
    // 23:59 of the same day.
    await settle(Date.parse('2026-12-16T23:59:00+01:00') - Date.now());
    expect(shownTitle()).toBe(morning);

    const drawn = new Set([morning]);
    for (let day = 0; day < 5; day += 1) {
      await settle(DAY_MS);
      drawn.add(shownTitle());
    }

    expect(drawn.size).toBeGreaterThan(1);
  });

  test('A private item may come back up', async () => {
    const secret = captured(40, {
      title: 'Mon carnet',
      is_private: true,
      cover: aCover('C9', { width: 1_280, height: 720 }),
    });
    const app = await show([...recent(), secret], {
      server: undefined,
      writes: undefined,
    });

    expect(shownTitle()).toBe('Mon carnet');
    expect(within(card()).getByLabelText('Privé')).toBeVisible();
    expect(label()).toContain(', privé, ');
    // Its cover is asked by the image itself, to Hippo's server.
    expect(within(card()).getByTestId('cover-image', hidden).props.source.uri).toMatch(
      /\/api\/assets\/C9$/,
    );
    const asked = [...app.server.requests, ...app.writes.requests];
    expect(JSON.stringify(asked)).not.toContain(secret.id);
    expect(JSON.stringify(asked)).not.toContain('Mon carnet');
  });
});

describe("The card of the forgotten item is one of Aujourd'hui", () => {
  const DEV = aCategory(1, 'Dev');
  const JAVA = aCategory(2, 'Java & Spring', { parent_id: 1 });

  test('it tells what the item is and where it stands, in one label', async () => {
    const item = captured(400, {
      title: 'Spring Boot 4',
      site_name: 'spring.io',
      category_id: 2,
      content_type: 'tech_article',
      reading_minutes: 8,
      is_pinned: true,
      // Asked again: its fiche stays until the new one.
      status: 'queued',
      cover: aCover('C1'),
    });
    await show([...recent(), item], {
      content: {
        items: [...recent(), item],
        categories: [DEV, JAVA],
        contentTypes: [aContentType('tech_article', 'Article technique')],
      },
    });

    expect(allTexts(card()).map((text) => textOf(text).replaceAll('\u00a0', ' '))).toEqual([
      'Dev › Java & Spring',
      'En attente',
      'Spring Boot 4',
      'Capturé il y a 1 an, toujours à lire',
      'spring.io · Article technique · 8 min',
    ]);
    expect(within(card()).getByLabelText('Épinglé')).toBeVisible();
    expect(label()).toBe(
      'Spring Boot 4, Dev › Java & Spring, Lien, spring.io, Article technique, 8 min, en attente, ' +
        'épinglé, capturé il y a 1 an, toujours à lire',
    );
    const cover = within(card()).getByTestId('cover', hidden);
    expect(styleOf(cover).width).toBe(tokens.sizes.row);
  });

  test('its title is cut after three lines, never at the largest texts, which have no picture', async () => {
    const title = 'Le vocabulaire des nuages '.repeat(12).trim();
    await show([...recent(), captured(40, { title, cover: aCover('C1') })]);
    const lines = () => within(card()).getByText(title).props.numberOfLines;
    expect(lines()).toBe(3);

    await setFontScale(2);

    expect(lines()).toBeUndefined();
    expect(within(card()).queryByTestId('cover', hidden)).toBeNull();
    expect(label().startsWith(`${title}, `)).toBe(true);
  });
});

describe('Swipes are offered on « À lire » and « Reprendre la lecture » only', () => {
  test('Neither the reading to resume nor the forgotten item has a button', async () => {
    const resumed = anItem({
      title: 'Spring Boot',
      read_status: 'in_progress',
      read_progress: 0.4,
      read_progress_at: '2026-12-15T20:00:00Z',
    });
    await show([...recent(), captured(40), resumed]);

    const resume = today().getByRole('button', { name: /^Reprendre la lecture/ });
    for (const [block, only] of [
      ['today-resume', resume],
      ['today-forgotten', card()],
    ] as const) {
      const part = within(today().getByTestId(block));
      expect(part.getAllByRole('button', hidden)).toEqual([only]);
      expect(part.queryByTestId('card-buttons', hidden)).toBeNull();
    }
    // Its actions are in its menu; the other one has none.
    expect(actionsOf(resume)).toContain('Ne plus reprendre');
    expect(card().props.accessibilityActions ?? []).toEqual([]);
  });

  test('The item that comes back up has no swipe', async () => {
    const app = await show([...recent(), captured(40)]);

    expect(await startSwipe(card(), 'right', 0.5)).toBe(false);
    expect(offsetOf(card())).toBe(0);
    expect(await queued(app)).toEqual([]);
  });
});
