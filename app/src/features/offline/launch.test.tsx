// What the app does as it starts, on the real routes: what it clears before its stores are open
// (app-capture design D7), and the morning editions its first sync brings (news-today design D4).
import { anEdition, anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { heldEditions } from '@/features/offline/editions';
import { renderApp } from '@/testing/renderApp';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

test('the photos a killed app left being chosen or sent are deleted before the stores open', async () => {
  const image = 'captures/01M7A5K2800000000000000000.heic';

  const app = await renderApp({
    // Stores that never open: their own sweep cannot be what deletes the photos.
    openDb: () => new Promise(() => undefined),
    cacheFiles: ['ImagePicker/photo.heic', 'uploads/8D2C1E8A', image],
  });

  expect(app.export.cacheFiles()).toEqual([image]);
});

test.each([
  ['with a copy', { content: { items: [anItem()] } }],
  ['on a new copy', {}],
])('the editions of the server are held once the app has started, %s', async (_name, options) => {
  const app = await renderApp({
    ...options,
    editions: [anEdition('2026-12-03'), anEdition('2026-12-02')],
  });

  expect((await heldEditions(app.db)).map(({ date }) => date)).toEqual([
    '2026-12-03',
    '2026-12-02',
  ]);
  expect(app.server.editions.daysAsked).toEqual(['2026-12-03', '2026-12-02']);
});
