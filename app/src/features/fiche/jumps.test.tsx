// Going to a section is not reading (RG-75, RG-76, RG-149, fiche-redesign design D5): what a jump of
// the « Sommaire » leaves alone, when the reading counts again, and the way back to the place read.
// On the app's real routes, the writes answered by FakeWrites.
import { screen, within } from 'expo-router/testing-library';

import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import type { Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  allTexts,
  chooseFromMenu,
  ficheProgress,
  goBack,
  inLibraryList,
  layOutFiche,
  layOutSections,
  press,
  scrollCommands,
  scrollFiche,
  settle,
  textOf,
  type App,
} from '@/testing/renderApp';

/** Ten screens of 800: 7 200 points to scroll. */
const TEMPLATE_BOTTOM = 8_000;
const SPAN = TEMPLATE_BOTTOM - 800;
const at = (position: number) => position * SPAN;

const HEADINGS = ['Contexte', 'Réglages', 'Pièges', 'Liens', 'Fin'];
/** « Pièges » is where the fiche is at 60 %, under a little air. */
const TOPS = {
  'section:0': 400,
  'section:1': 2_000,
  'section:2': at(0.6) + 8,
  'section:3': 6_000,
  'section:4': 7_900,
};
const CONTENT = { contentHeight: 12_000 };

const reading = (progress: number, overrides: Partial<Item> = {}) =>
  anAnalysedItem(
    {
      ...genericExample(),
      sections: HEADINGS.map((heading) => ({ heading, body: `Le texte de ${heading}.` })),
      key_points: [],
    },
    {
      title: 'Conférence Go',
      read_status: 'in_progress',
      read_progress: progress,
      read_progress_at: '2026-12-01T08:00:00Z',
      ...overrides,
    },
  );

async function open(item: Item): Promise<App> {
  const app = await openFiche([item], {
    writes: (writes) => {
      writes.fallback = () => writeAnswers.ok({});
    },
  });
  await layOutFiche({ templateBottom: TEMPLATE_BOTTOM });
  await layOutSections(TOPS, CONTENT);
  scrollCommands();
  return app;
}

const progressBodies = (app: App) =>
  app.writes.requests
    .filter((request) => request.method === 'PUT' && request.path.endsWith('/progress'))
    .map((request) => request.body);

const openContents = () => press(screen.getByRole('button', { name: /^Sommaire, / }));
const rows = () => within(screen.getByTestId('contents-scroll')).getAllByRole('button');
const titles = () => rows().map((row) => textOf(allTexts(row)[0]!).replaceAll('\u00a0', ' '));
const back = () => titles().filter((title) => title.startsWith('Revenir à'));

/** Chooses a line of the « Sommaire », then ends the scroll it asks for, as iOS does. */
async function goTo(title: string): Promise<number> {
  await openContents();
  scrollCommands();
  await press(rows()[titles().indexOf(title)]!);
  const [command] = scrollCommands() as { y: number }[];
  if (command === undefined) {
    throw new Error(`« ${title} » scrolled nothing`);
  }
  await scrollFiche(command.y, { drag: false });
  return command.y;
}

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('Going to a section is not reading', () => {
  test('A jump to the last section does not read the fiche', async () => {
    const app = await open(reading(0.3));

    const y = await goTo('Fin');
    expect(y).toBeGreaterThan(at(0.95));
    expect(ficheProgress()).toBe(30);
    await scrollFiche(y + 100);
    await settle(6_000);
    expect(ficheProgress()).toBe(30);
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([]);
    const row = inLibraryList().getByRole('button', { name: /^Conférence Go, / });
    expect(row.props.accessibilityLabel).toMatch(/lu, laissé à 30 %$/);
  });

  test('a fiche taken to its start, then pulled down, keeps its place', async () => {
    const app = await open(reading(0.3));

    const top = await goTo('Début de la fiche');
    await scrollFiche(top - 90);
    await scrollFiche(top, { drag: false });
    await openContents();
    expect(back()).toEqual(['Revenir à 30 %']);
    await goBack();
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([]);
  });

  test('Reading from the section chosen counts again', async () => {
    const app = await open(reading(0.3));
    const y = await goTo('Pièges');
    expect(y).toBeCloseTo(at(0.6));

    // A screen in two gestures, less one point, then that point.
    await scrollFiche(y + 400);
    await scrollFiche(y + 799);
    expect(ficheProgress()).toBe(30);
    await scrollFiche(y + 801, { drag: false });

    const reached = Math.round(((y + 801) / SPAN) * 100);
    expect(reached).toBeGreaterThan(60);
    expect(ficheProgress()).toBe(reached);
    await goBack();
    await settle();
    expect(progressBodies(app)).toEqual([{ read_progress: expect.closeTo((y + 801) / SPAN, 5) }]);
  });

  test('a fiche analysed again after a jump is read as any other', async () => {
    const item = reading(0.3);
    const app = await open(item);
    await goTo('Pièges');

    await app.syncs({
      items: [{ ...item, analyzed_at: '2026-12-03T03:00:00Z', read_progress: 0 }],
    });
    expect(ficheProgress()).toBe(0);
    await scrollFiche(at(0.62));

    // Much less than a screen further: the jump was made on the fiche before.
    expect(ficheProgress()).toBe(62);
  });

  test('Reading what is below the fiche does not count', async () => {
    const app = await open(reading(0.3, { annotations: 'Un long texte fictif.' }));
    await layOutSections({ annotations: 8_200 });

    const y = await goTo('Mes annotations');
    await scrollFiche(y + 900);
    await scrollFiche(y + 2_900);
    expect(ficheProgress()).toBe(30);
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([]);
  });

  test('A jump from a place not recorded yet records it when leaving', async () => {
    const app = await open(reading(0.3));
    await scrollFiche(at(0.34));

    await goTo('Liens');
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([{ read_progress: expect.closeTo(0.34, 5) }]);
  });

  test('A short fiche counts again too', async () => {
    const app = await openFiche([reading(0.1)], {
      writes: (writes) => {
        writes.fallback = () => writeAnswers.ok({});
      },
    });
    const iPhone = { height: 874, headerHeight: 116, tabBarHeight: 83 };
    await layOutFiche({ templateBottom: 675 + 600, ...iPhone });
    await layOutSections({ ...TOPS, 'section:4': 1_200 }, { contentHeight: 2_000 });
    await openContents();
    scrollCommands();
    await press(rows()[titles().indexOf('Fin')]!);
    const [{ y }] = scrollCommands() as [{ y: number }];
    await scrollFiche(y, { height: 874, drag: false });
    const end = 600 - 116;
    expect(y).toBeGreaterThanOrEqual(end);
    expect(ficheProgress()).toBe(10);

    await scrollFiche(end - 299, { height: 874 });
    expect(ficheProgress()).toBe(10);
    await scrollFiche(end - 300, { height: 874 });
    expect(ficheProgress()).toBe(50);
    await goBack();
    await settle();
    expect(progressBodies(app)).toEqual([{ read_progress: 0.5 }]);
  });
});

describe('The place read before a jump can be found again', () => {
  test('Revenir goes back to the place read', async () => {
    const app = await open(reading(0.1));
    await scrollFiche(at(0.3));
    await goTo('Pièges');
    await goTo('Liens');

    await openContents();
    expect(titles()[0]).toBe('Revenir à 30 %');
    scrollCommands();
    await press(rows()[0]!);
    expect(scrollCommands()).toEqual([{ y: expect.closeTo(at(0.3), 5), animated: true }]);
    await scrollFiche(at(0.3), { drag: false });
    expect(ficheProgress()).toBe(30);

    await openContents();
    expect(back()).toEqual([]);
    await press(screen.getByRole('button', { name: 'OK' }));
    // The reading counts again, from there.
    await scrollFiche(at(0.32));
    expect(ficheProgress()).toBe(32);
    await goBack();
    await settle();
    expect(progressBodies(app).at(-1)).toEqual({ read_progress: expect.closeTo(0.32, 5) });
  });

  test('coming back from the end of the fiche does not read it on the way', async () => {
    const app = await open(reading(0.3));
    await goTo('Fin');
    await openContents();
    await press(rows()[0]!);

    // The scroll of the app passes by the end of the fiche.
    await scrollFiche(at(0.99), { drag: false });
    await scrollFiche(at(0.6), { drag: false });
    await scrollFiche(at(0.3), { drag: false });
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([]);
  });

  test('a finger that stops the way back near the end does not read the fiche', async () => {
    const app = await open(reading(0.3));
    await goTo('Fin');
    await openContents();
    await press(rows()[0]!);

    await scrollFiche(at(0.99), { drag: false });
    await scrollFiche(at(0.98));
    expect(ficheProgress()).toBe(30);
    // The place is still offered: the fiche did not get there.
    await openContents();
    expect(back()).toEqual(['Revenir à 30 %']);
    await press(screen.getByRole('button', { name: 'OK' }));
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([]);
  });

  test('back at a place the fiche did not leave, the reading counts at once', async () => {
    await open(reading(0.1));
    await scrollFiche(at(0.6));
    // « Pièges » is where the reader already is: nothing moves, there nor back.
    await goTo('Pièges');
    await openContents();
    await press(rows()[0]!);
    expect(scrollCommands().at(-1)).toEqual({ y: expect.closeTo(at(0.6), 5), animated: true });

    // iOS sends no event for a scroll to where it is.
    await scrollFiche(at(0.62));

    expect(ficheProgress()).toBe(62);
  });

  test('Without a jump nothing is offered', async () => {
    await open(reading(0.1));
    await scrollFiche(at(0.3));

    await openContents();

    expect(titles()[0]).toBe('Début de la fiche');
    expect(back()).toEqual([]);
  });

  test('a fiche already read, just opened, offers no way back', async () => {
    await open(
      reading(1, { read_status: 'read', read_at: '2026-11-25T08:00:00Z', read_progress_at: null }),
    );
    await goTo('Pièges');

    await openContents();

    expect(back()).toEqual([]);
  });

  test('A jump keeps the place offered at the opening', async () => {
    await open(reading(0.42));
    expect(screen.getByRole('button', { name: 'Reprendre à 42 %' })).toBeVisible();

    await goTo('Pièges');
    expect(screen.queryByRole('button', { name: 'Reprendre à 42 %' })).toBeNull();

    await openContents();
    expect(titles()[0]).toBe('Revenir à 42 %');
  });

  test('taking the fiche out of the reading between two jumps keeps the place', async () => {
    const app = await open(reading(0.42));
    await goTo('Pièges');
    // Still waiting in the queue: the copy shows it as read.
    app.writes.networkOff = true;
    await chooseFromMenu('Ne plus reprendre');
    await settle();
    expect(screen.getByText('Lu ✓')).toBeVisible();
    await goTo('Liens');

    await openContents();

    expect(back()).toEqual(['Revenir à 42 %']);
  });

  test('a jump after the reading counted again takes the new place', async () => {
    await open(reading(0.1));
    const y = await goTo('Réglages');
    await scrollFiche(y + 800);
    const reached = Math.round(((y + 800) / SPAN) * 100);
    await goTo('Fin');

    await openContents();

    expect(back()).toEqual([`Revenir à ${reached} %`]);
  });

  test('a sheet open during another analysis no longer says where the reader is', async () => {
    const item = reading(0.3);
    const app = await open(item);
    await goTo('Pièges');
    await openContents();
    const sheet = within(screen.getByTestId('contents-scroll'));
    expect(back()).toEqual(['Revenir à 30 %']);
    expect(sheet.getByText('Tu es ici')).toBeVisible();

    await app.syncs({ items: [{ ...item, analyzed_at: '2026-12-03T03:00:00Z' }] });

    expect(titles()).toEqual(['Début de la fiche', ...HEADINGS]);
    expect(sheet.queryByText('Tu es ici')).toBeNull();
  });

  test('Another analysis forgets the place', async () => {
    const item = reading(0.1);
    const app = await open(item);
    await scrollFiche(at(0.3));
    await goTo('Pièges');

    await app.syncs({
      items: [{ ...item, analyzed_at: '2026-12-03T03:00:00Z', read_progress: 0 }],
    });
    await openContents();

    expect(back()).toEqual([]);
  });
});
