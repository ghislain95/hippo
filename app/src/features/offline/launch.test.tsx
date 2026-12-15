// What the app clears as it starts, before its stores are open (app-capture design D7), on the
// real routes.
import { tearDown } from '@/features/offline/__fixtures__/harness';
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
