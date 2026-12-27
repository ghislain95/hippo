// The order of Aujourd'hui, on the app's real routes (today-scene design D9): nothing of the screen is
// lost, and each block has one place.
import { captureLink } from '@/features/capture/__fixtures__/sheet';
import { stories } from '@/features/edition/__fixtures__/edition';
import { anEdition, anItem, type PageContent } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { statsAnswers } from '@/testing/fakeStats';
import { allTexts, inTab, renderApp, textOf, type AppOptions } from '@/testing/renderApp';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

/** Of these texts, or beginnings of texts, those Aujourd'hui shows, from its top. */
const order = (texts: string[]) =>
  allTexts(inTab('today').getByTestId('today-screen'))
    .map(textOf)
    .flatMap((shown) => texts.filter((text) => shown.startsWith(text)));

/** Seven items to read, the two oldest captured 40 days ago, and one in progress. */
const library = (): PageContent => ({
  items: [
    ...['12-14', '12-13', '12-12', '12-11', '12-10', '11-06', '11-06'].map((day, n) =>
      anItem({ title: `Élément ${n}`, created_at: `2026-${day}T09:00:00Z` }),
    ),
    anItem({
      title: 'Spring Boot',
      read_status: 'in_progress',
      read_progress: 0.42,
      read_progress_at: '2026-12-15T20:00:00Z',
    }),
    anItem({ read_status: 'read', analyzed_at: '2026-12-16T02:00:00Z' }),
  ],
  lastReviewAt: '2026-12-16T01:00:00Z',
});

/** Aujourd'hui on the morning of an edition, with everything it can show at once. */
const showAll = (options: AppOptions = {}) =>
  renderApp({
    now: '2026-12-16T07:30:00+01:00',
    content: library(),
    editions: [anEdition('2026-12-16', { general: stories(1) })],
    writes: (writes) => {
      writes.networkOff = true;
    },
    stats: statsAnswers.stats({ budget_reached: true }),
    ...options,
  });

describe("Aujourd'hui keeps one order", () => {
  test("Aujourd'hui is in order", async () => {
    await showAll({ server: (server) => server.answer(answers.noAnswer()) });

    await captureLink('https://example.com/a');

    const blocks = [
      'Mercredi 16 décembre',
      'Revue de la nuit',
      'Hors ligne',
      'Budget du mois atteint',
      'À envoyer · 1',
      "L'édition du matin",
      'Reprendre la lecture',
      'À lire',
      'Remonté à la surface',
    ];
    expect(order(blocks)).toEqual(blocks);
  });

  test('the notice of a whole copy made again comes before the edition', async () => {
    await showAll({ server: (server) => server.answer(answers.expired(), answers.never()) });

    const blocks = [
      'Revue de la nuit',
      'Budget du mois atteint',
      'La copie locale ne correspond plus au serveur',
      "L'édition du matin",
      'Reprendre la lecture',
    ];
    expect(order(blocks)).toEqual(blocks);
  });

  test('« Rien à lire » is said under the edition, once it is read', async () => {
    await showAll({
      content: {},
      editions: [anEdition('2026-12-16', { general: stories(1), read_at: '2026-12-16T06:10:00Z' })],
    });

    const blocks = ['Mercredi 16 décembre', 'Édition du matin lue', 'Rien à lire'];
    expect(order(blocks)).toEqual(blocks);
  });
});
