// The bottle on the sea of Aujourd'hui and what it gives back (RG-167, sea-fantasies design D2, D3), on the
// app's real routes and a real copy. Which item a Sunday gives is proven in
// `features/offline/queries.bottle.test.ts`, how the bottle moves in `scene/bottle.test.tsx`.
import { act, fireEvent, within } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { anAnalysedItem, genericExample } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  allTexts,
  closesInto,
  goBack,
  grownScreens,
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

import { anotherOf, onItsSunday, readLongAgo } from './__fixtures__/bottle';

const NAME = 'Une bouteille à la mer';
const TITLE = 'Le vocabulaire des nuages';
const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');

/** The server answers neither the syncs nor the writes. */
const unanswered: Pick<AppOptions, 'server' | 'writes'> = {
  server: (server) => {
    server.fallback = () => answers.noAnswer();
  },
  writes: (writes) => {
    writes.networkOff = true;
  },
};
const show = (item: Item, options: AppOptions = {}): Promise<App> =>
  renderApp({ now: onItsSunday(item), content: { items: [item] }, ...unanswered, ...options });

const today = () => inTab('today');
const bottle = () => today().getByRole('button', { name: NAME });
const card = () => today().queryByTestId('bottle-card');
const drawn = (testID: string) => today().queryByTestId(testID, hidden);
const isUnfolded = () => bottle().props.accessibilityState.expanded;

beforeEach(() => setFontScale(1));

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.restoreAllMocks();
  await tearDown();
});

describe('The bottle gives back what it holds', () => {
  test('The bottle is opened, then its fiche', async () => {
    const { id } = readLongAgo();
    const item = anAnalysedItem(genericExample(), { ...readLongAgo(), id, title: TITLE });
    await show(item);
    expect(isUnfolded()).toBe(false);
    // Neither its title, nor a word more than its name, which only VoiceOver has.
    expect(today().queryByText(TITLE, hidden)).toBeNull();
    expect(today().queryByText(/bouteille|rouvert/i, hidden)).toBeNull();

    await press(bottle());

    expect(isUnfolded()).toBe(true);
    expect(today().getByRole('header', { name: NAME })).toBeVisible();
    expect(within(card()!).getByText(TITLE)).toBeVisible();
    expect(within(card()!).getByText('Lu le 14 mars, et gardé depuis')).toBeVisible();
    expect(card()!.props.accessibilityLabel).toMatch(
      /^Le vocabulaire des nuages, .*, lu le 14 mars, et gardé depuis$/,
    );
    // A touch of curiosity opens nothing.
    expect(grownScreens()).toEqual([]);

    await press(card()!);

    expect(today().getByRole('header', { name: TITLE })).toBeVisible();
    expect(shownTab()).toBe('today');
    expect(grownScreens()).toEqual([`/item/${item.id}`]);
    expect(closesInto()).toContain(TITLE);
  });

  test('The bottle is closed again', async () => {
    await show(readLongAgo());
    await press(bottle());
    await settle(400);
    expect(card()).not.toBeNull();

    await press(bottle());
    await settle(400);

    expect(drawn('bottle-card')).toBeNull();
    expect(drawn('today-bottle')).toBeNull();
    expect(isUnfolded()).toBe(false);
  });

  test('Without a bottle nothing changes', async () => {
    const item = readLongAgo();
    for (const [items, now] of [
      [[anItem()], onItsSunday(item)],
      [[item], onItsSunday(item, '09:00', 1)],
    ] as const) {
      await renderApp({ now, content: { items: [...items] }, ...unanswered });

      expect(today().queryByRole('button', { name: NAME, ...hidden })).toBeNull();
      expect(drawn('scene-bottle')).toBeNull();
      expect(drawn('today-bottle')).toBeNull();
      expect(today().queryByText(/bouteille/i, hidden)).toBeNull();
    }
  });

  test('the year is written when it is another one', async () => {
    const item = readLongAgo({ read_progress_at: '2025-12-01T09:00:00Z' });
    await show(item);

    await press(bottle());

    expect(within(card()!).getByText('Lu le 1er décembre 2025, et gardé depuis')).toBeVisible();
  });

  test('a private item has its lock, and nothing of the bottle is sent', async () => {
    const secret = readLongAgo({ title: 'Mon carnet', is_private: true });
    const app = await show(secret, { server: undefined, writes: undefined });

    await press(bottle());

    expect(within(card()!).getByLabelText('Privé')).toBeVisible();
    expect(card()!.props.accessibilityLabel).toContain(', privé, ');
    const asked = [...app.server.requests, ...app.writes.requests];
    expect(JSON.stringify(asked)).not.toContain(secret.id);
    expect(await app.queue.pending()).toEqual([]);
  });

  test('another item is another bottle, which comes closed', async () => {
    const item = readLongAgo({ title: 'Premier' });
    const other = anotherOf(item, { title: 'Second' });
    const app = await show(item, { content: { items: [item, other] } });
    await press(bottle());
    const first = textOf(within(card()!).getByText(/^(Premier|Second)$/));

    await app.syncs({ deletedItems: [first === 'Premier' ? item.id : other.id] });
    await settle(400);

    expect(isUnfolded()).toBe(false);
    expect(drawn('bottle-card')).toBeNull();
    await press(bottle());
    expect(within(card()!).getByText(first === 'Premier' ? 'Second' : 'Premier')).toBeVisible();
  });

  test('it goes with its Sunday, its card with it', async () => {
    const item = readLongAgo();
    await show(item, { now: onItsSunday(item, '23:58') });
    await press(bottle());
    expect(card()).not.toBeNull();

    await settle(3 * 60_000);
    await settle(400);

    expect(today().queryByRole('button', { name: NAME })).toBeNull();
    expect(drawn('bottle-card')).toBeNull();
    expect(drawn('scene-bottle')).toBeNull();
  });

  test('back from its fiche, read again, the bottle has gone', async () => {
    const item = readLongAgo();
    const app = await show(item);
    await press(bottle());
    await press(card()!);

    // As its position does once it is read on.
    await act(async () => {
      await app.engine.writeItem(
        item.id,
        (queue, ms) => queue.recordPosition(item.id, 0.2, item.analyzed_at!, ms),
        { notify: true },
      );
    });
    await goBack();
    await settle(2_000);

    expect(today().queryByRole('button', { name: NAME })).toBeNull();
    expect(drawn('bottle-card')).toBeNull();
  });
});

describe('A bottle floats on the sea', () => {
  const hold = (width: number, height: number, fontScale: number) =>
    act(async () => Dimensions.set({ window: { ...window, width, height, fontScale } }));

  test('it is over neither the date, the texts nor the mascot, on any iPhone and at any text size', async () => {
    const item = readLongAgo();
    const waiting = anItem({ analyzed_at: '2026-04-01T03:00:00Z' });
    for (const [width, height] of [
      [375, 667],
      [402, 874],
      [440, 956],
    ] as const) {
      for (const fontScale of [1, 1.353, 1.786, 3.571]) {
        for (const time of ['09:00', '15:00', '23:00']) {
          await hold(width, height, fontScale);
          await show(item, {
            now: onItsSunday(item, time),
            content: { items: [item, waiting], lastReviewAt: '2026-03-31T03:00:00Z' },
          });
          const style = (testID: string) => styleOf(drawn(testID)!);

          const frame = style('scene-bottle');
          expect(Number(frame.height)).toBeGreaterThanOrEqual(54);
          expect(Number(frame.height)).toBeLessThanOrEqual(78);
          // From the front wave up, turned and lifted: far under the least air there is below the date.
          const top = Number(frame.height) + Number(frame.bottom);
          const place = style('scene-bottle-press');
          expect(Number(place.height)).toBeGreaterThanOrEqual(top);
          expect(Number(place.height)).toBeLessThan(Number(style('scene-drawing').minHeight) / 2);
          // It ends where the water begins, which holds the texts.
          expect(Number(place.top)).toBe(-Number(place.height));
          expect(Math.min(Number(place.width), Number(place.height))).toBeGreaterThanOrEqual(44);

          const mascot = Number(style('scene-mascot').right) + Number(style('mascot').width);
          expect(Number(place.left) + Number(place.width)).toBeLessThan(width - mascot);
          expect(Number(place.left)).toBeLessThan(Number(frame.left));
        }
      }
    }
  }, 60_000);

  test('it is drawn behind the front wave and over the middle one, by day and by night', async () => {
    const item = readLongAgo();
    const sources = new Set<unknown>();
    for (const time of ['13:00', '23:00']) {
      await show(item, { now: onItsSunday(item, time) });
      const drawing = drawn('scene-drawing')!;
      const ids = drawing.children.map((child) =>
        typeof child === 'string' ? child : child.props.testID,
      );
      expect(ids.indexOf('scene-bottle')).toBeGreaterThan(ids.indexOf('scene-middle'));
      // The front wave is in the water, laid over all this drawing.
      expect(within(drawing).queryByTestId('wave-near', hidden)).toBeNull();
      // Silent: only its place is read.
      expect(today().queryByTestId('scene-bottle-drawing')).toBeNull();
      sources.add(drawn('scene-bottle-drawing')!.props.source);
    }
    expect(sources.size).toBe(2);
  });

  test('VoiceOver finds it where it is seen, over what there is to do, and the scene says nothing of it', async () => {
    const item = readLongAgo();
    await show(item, {
      content: {
        items: [item, anItem({ analyzed_at: '2026-04-01T03:00:00Z' })],
        lastReviewAt: '2026-03-31T03:00:00Z',
      },
    });

    const water = within(drawn('scene-water')!);
    expect(water.getAllByRole('button').map(({ props }) => props.testID)).toEqual([
      'scene-bottle-press',
      expect.not.stringMatching('scene-bottle-press'),
    ]);
    expect(allTexts(drawn('today-scene')!).map(textOf).join()).not.toMatch(/bouteille/i);
  });

  test('it answers a finger by its size, and its place is round for its drop', async () => {
    await show(readLongAgo());
    const scale = () => {
      const { transform } = styleOf(drawn('scene-bottle-drawing')!.parent!);
      return (transform as { scale: number }[])[0]!.scale;
    };
    expect(scale()).toBe(1);

    await fireEvent(bottle(), 'pressIn');
    expect(scale()).toBe(0.97);
    await fireEvent(bottle(), 'pressOut');
    expect(scale()).toBe(1);

    const { height, borderRadius } = styleOf(bottle());
    expect(borderRadius).toBe(Number(height) / 2);
  });
});
