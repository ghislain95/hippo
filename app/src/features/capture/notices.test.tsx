// What the app says once of a capture (capture-screen, app-capture design D5, D7), on the real
// routes: a link already in Hippo, an image iOS deleted before its sending.
import { screen } from 'expo-router/testing-library';

import { anItem, lastPage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { emptyCaches } from '@/testing/fakeFileSystem';
import { writeAnswers, type FakeWrites } from '@/testing/fakeWrites';
import {
  alertsShown,
  inTab,
  pressAlertButton,
  renderApp,
  settle,
  shownTab,
  type App,
} from '@/testing/renderApp';

import {
  captureImage,
  captureLink,
  field,
  lines,
  openSheet,
  received,
  sheetIsOpen,
  typeIn,
  URL_FIELD,
} from './__fixtures__/sheet';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const LINK = 'https://example.com/a';
const TITLE = 'Déjà dans Hippo';
/** The item of the link, synced before the capture. */
const known = () =>
  anItem({
    title: 'Tables',
    url: LINK,
    user_note: 'Déjà noté',
    created_at: '2026-12-01T10:00:00Z',
  });
const networkOff = (writes: FakeWrites) => {
  writes.networkOff = true;
};

/** The server of the captures answers again, and a sync succeeds, then its replay. */
async function backOnline(app: App): Promise<void> {
  app.writes.networkOff = false;
  await app.syncs({});
  await settle();
}

const duplicates = () => alertsShown().filter(({ title }) => title === TITLE);

describe('A duplicate link is said once', () => {
  test('A duplicate is said and opened', async () => {
    const item = known();
    const app = await renderApp({ content: { items: [item] } });
    app.writes.answer(writeAnswers.ok(item));

    await captureLink(LINK, { userNote: 'à tester' });
    await app.syncs({});

    expect(alertsShown()).toMatchObject([
      {
        title: TITLE,
        message: 'Ce lien était déjà enregistré. Ta note lui a été ajoutée.',
        buttons: [{ text: 'OK' }, { text: 'Ouvrir' }],
      },
    ]);
    await pressAlertButton('Ouvrir');
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(shownTab()).toBe('today');
    expect(inTab('today').getByText('Déjà noté')).toBeVisible();
  });

  test('a duplicate captured private says that its item is now private', async () => {
    const item = known();
    const app = await renderApp({ content: { items: [item] } });
    app.writes.answer(writeAnswers.ok({ ...item, is_private: true }));

    await captureLink(LINK, { isPrivate: true });

    expect(duplicates().map(({ message }) => message)).toEqual([
      'Ce lien était déjà enregistré. Il est maintenant privé.',
    ]);
  });

  test('A duplicate the copy lacks has no Ouvrir', async () => {
    const app = await renderApp({ content: {} });
    app.writes.answer(writeAnswers.ok(known()));

    await captureLink(LINK);

    expect(duplicates()).toHaveLength(1);
    expect(duplicates()[0]?.buttons.map(({ text }) => text)).toEqual(['OK']);
  });

  test('A capture sent again is not called a duplicate', async () => {
    const app = await renderApp({ content: { items: [anItem()] } });
    app.writes.answer(
      writeAnswers.noAnswer(),
      writeAnswers.ok(anItem({ url: LINK, created_at: '2026-12-03T09:00:00Z' })),
    );
    await captureLink(LINK);
    expect(lines()).toEqual(['Lien, example.com/a, Pas encore envoyée · 10:00']);

    await backOnline(app);

    expect(received(app)).toHaveLength(2);
    expect(alertsShown()).toEqual([]);
  });

  test('A duplicate captured without network is said too', async () => {
    const item = known();
    const app = await renderApp({ content: { items: [item] }, writes: networkOff });
    await captureLink(LINK);
    expect(alertsShown()).toEqual([]);
    app.writes.answer(writeAnswers.ok(item));

    await backOnline(app);
    await app.syncs({});

    expect(duplicates()).toHaveLength(1);
  });

  test('A capture cut by the end of the app is not called a duplicate', async () => {
    const killed = await renderApp({
      content: { items: [known()] },
      writes: (writes) => {
        writes.answer(writeAnswers.never());
      },
    });
    await captureLink('https://example.com/b');
    expect(received(killed)).toHaveLength(1);

    const app = await renderApp({
      relaunch: killed,
      writes: (writes) => {
        writes.answer(
          writeAnswers.ok(
            anItem({ url: 'https://example.com/b', created_at: '2026-12-03T09:00:00Z' }),
          ),
        );
      },
    });
    await settle();

    expect(received(app)).toEqual(received(killed));
    expect(alertsShown()).toEqual([]);
  });

  test('A duplicate said over a sheet has no Ouvrir, and leaves what is typed there', async () => {
    const item = known();
    const app = await renderApp({ content: { items: [item] }, writes: networkOff });
    await captureLink(LINK);
    await openSheet();
    await typeIn(URL_FIELD, 'https://example.com/b');
    app.writes.answer(writeAnswers.ok(item));
    await backOnline(app);

    expect(duplicates().map(({ buttons }) => buttons.map(({ text }) => text))).toEqual([['OK']]);
    await pressAlertButton('OK');
    expect(sheetIsOpen(app)).toBe(true);
    expect(field(URL_FIELD)).toHaveDisplayValue('https://example.com/b');
  });
});

describe('A lost image is said once', () => {
  test('An image deleted by iOS is said', async () => {
    const first = await renderApp({ content: {}, writes: networkOff });
    await captureImage(first, 'a.heic');
    expect(lines()).toEqual(['Image · HEIC · 0,1 Mo, Pas encore envoyée · 10:00']);
    emptyCaches();

    const app = await renderApp({ relaunch: first });
    await settle();
    await app.syncs({});

    expect(alertsShown()).toMatchObject([
      {
        title: "Une image n'a pas pu partir",
        message:
          "iOS a fait de la place et l'a effacée avant l'envoi. Elle est toujours dans Photos : capture-la de nouveau.",
        buttons: [{ text: 'OK' }],
      },
    ]);
    expect(screen.queryByTestId('to-send')).toBeNull();
    expect(received(app)).toEqual([]);

    await renderApp({ relaunch: app });
    await settle();
    expect(alertsShown()).toEqual([]);
  });

  test('the image of an app opened again is still sent', async () => {
    const first = await renderApp({ content: {}, writes: networkOff });
    await captureImage(first, 'a.png', new Uint8Array([4, 2]));

    const app = await renderApp({
      relaunch: first,
      writes: (writes) => {
        writes.answer(writeAnswers.created(anItem()));
      },
      server: (server) => {
        server.fallback = () => answers.page(lastPage({}, 'T5'));
      },
    });
    await settle();

    expect(received(app)).toMatchObject([{ image: { bytes: new Uint8Array([4, 2]) } }]);
    expect(alertsShown()).toEqual([]);
  });
});
