// « À envoyer » on the real routes (capture-screen, app-capture design D6): its lines, their states
// and what touching one offers.
import { act } from 'expo-router/testing-library';

import {
  anEdition,
  anEditionStory,
  anItem,
  lastPage,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { cacheFiles } from '@/testing/fakeFileSystem';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  actionSheetsShown,
  alertsShown,
  chooseInActionSheet,
  clipboardTexts,
  goBack,
  inTab,
  listedTitles,
  press,
  pressTab,
  renderApp,
  screenText,
  settle,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

import {
  block,
  captureImage,
  captureLink,
  captureNote,
  lines,
  onlyLine,
  received,
} from './__fixtures__/sheet';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const LINK = 'https://example.com/a';
const WAITING = 'Pas encore envoyée. Retirée, elle ne partira pas.';

async function start(options: AppOptions = {}): Promise<App> {
  return renderApp({ content: {}, ...options });
}

const offline: AppOptions = {
  writes: (writes) => {
    writes.networkOff = true;
  },
};

/** The server of the captures answers again, and a sync succeeds, then its replay. */
async function backOnline(app: App): Promise<void> {
  app.writes.networkOff = false;
  await app.syncs({});
  await settle();
}

describe('The block lists the captures to send', () => {
  test('Captures made without network are listed', async () => {
    const app = await start(offline);
    app.clock.ms = Date.parse('2026-12-03T09:38:00+01:00');
    await captureLink(LINK);
    app.clock.ms = Date.parse('2026-12-03T09:40:00+01:00');
    await captureNote('\n Idée de potager \nplanter l’ail', { isPrivate: true });

    expect(block().getByRole('header', { name: 'À envoyer · 2' })).toBeVisible();
    expect(block().getByText('example.com/a')).toBeVisible();
    expect(block().getByText('Pas encore envoyée · 09:38')).toBeVisible();
    expect(block().getByText('Idée de potager')).toBeVisible();
    expect(block().getByText('Privée · pas encore envoyée · 09:40')).toBeVisible();
    expect(lines()).toEqual([
      'Lien, example.com/a, Pas encore envoyée · 09:38',
      'Note, Idée de potager, Privée · pas encore envoyée · 09:40',
    ]);
  });

  test('A capture being sent says so', async () => {
    const app = await start();
    const held = app.writes.hold();
    app.writes.answer(held.answer);

    await captureLink(LINK);

    expect(received(app)).toHaveLength(1);
    expect(lines()).toEqual(['Lien, example.com/a, Envoi…']);
    expect(block().getByText('Envoi…')).toBeVisible();
    await act(async () => held.release(writeAnswers.created(anItem())));
    await settle();
  });

  test('No capture to send, no block', async () => {
    await start();
    expect(screenText()).not.toContain('À envoyer');

    await pressTab('library');
    expect(screenText()).not.toContain('À envoyer');
  });
});

describe('The block leaves out the news items kept', () => {
  test('A kept news item is told by its event, not by the block', async () => {
    const link = 'https://octet.example.com/budget';
    const edition = anEdition('2026-12-03', {
      general: [
        anEditionStory({
          title: 'Arvenel',
          articles: [{ media: 'Octet', title: 'Un budget', url: link, link_only: false }],
        }),
      ],
    });
    const app = await start({ ...offline, editions: [edition] });
    await press(inTab('today').getByRole('button', { name: /^Arvenel, / }));

    await press(inTab('today').getByRole('button', { name: /^Garder, / }));
    await settle();

    expect(await app.captures.all()).toHaveLength(1);
    for (const tab of ['today', 'library'] as const) {
      expect(inTab(tab).queryByTestId('to-send')).toBeNull();
    }

    app.server.editions.kept = [];
    await app.syncs({});
    await goBack();

    expect(block().getByText('octet.example.com/budget')).toBeVisible();
  });
});

describe('A capture leaves the block when its item arrives', () => {
  test('The line gives way to the card', async () => {
    const item = anItem({ title: 'Les tables de hachage', url: LINK, status: 'queued' });
    const app = await start();
    app.writes.answer(writeAnswers.created(item));
    app.server.fallback = () =>
      answers.page(lastPage({ items: app.writes.requests.length > 0 ? [item] : [] }, 'T3'));

    await captureLink(LINK);
    await settle();
    await pressTab('library');
    await settle();

    expect(inTab('library').queryByTestId('to-send')).toBeNull();
    await press(inTab('library').getByRole('button', { name: 'Tous les éléments, 1 élément' }));
    expect(listedTitles()).toEqual(['Les tables de hachage']);
    expect(await app.captures.all()).toEqual([]);
  });

  test('An accepted capture waits for the sync', async () => {
    const app = await start();
    app.writes.answer(writeAnswers.created(anItem({ url: LINK })));
    app.server.fallback = () => answers.status(500);

    await captureLink(LINK);
    await settle();

    expect(lines()).toEqual(['Lien, example.com/a, Envoyée']);
    // It can be copied, not removed.
    await press(onlyLine());
    expect(actionSheetsShown()).toEqual([
      { title: undefined, options: ['Copier le lien', 'Annuler'], destructive: undefined },
    ]);
  });
});

describe('A line offers to copy and to remove', () => {
  test('A refused note is copied, then removed', async () => {
    const app = await start();
    app.writes.answer(writeAnswers.problem(400, 'about:blank', 'Refus.'));
    await captureNote('Idée corrigée');

    await press(onlyLine());
    expect(actionSheetsShown()).toEqual([
      {
        title:
          "Refusée par Hippo. Copie le texte pour le garder ailleurs, ou retire la capture de l'iPhone.",
        options: ['Copier le texte', 'Retirer', 'Annuler'],
        destructive: 'Retirer',
      },
    ]);
    await chooseInActionSheet('Copier le texte');
    expect(clipboardTexts()).toEqual(['Idée corrigée']);
    expect(lines()).toHaveLength(1);

    await press(onlyLine());
    await chooseInActionSheet('Retirer');
    await settle();

    expect(inTab('today').queryByTestId('to-send')).toBeNull();
    await app.syncs({});
    expect(received(app)).toHaveLength(1);
  });

  test('A removed image leaves no file', async () => {
    const app = await start(offline);
    await captureImage(app, 'a.heic');
    expect(cacheFiles()).toHaveLength(1);

    await press(onlyLine());
    expect(actionSheetsShown()).toEqual([
      { title: WAITING, options: ['Retirer', 'Annuler'], destructive: 'Retirer' },
    ]);
    await chooseInActionSheet('Retirer');
    await settle();

    expect(inTab('today').queryByTestId('to-send')).toBeNull();
    expect(cacheFiles()).toEqual([]);
  });

  test('A removal that fails is said', async () => {
    let refuses = false;
    const app = await start({
      ...offline,
      openQueue: async (queue) => {
        const { db, faults } = faultyDb(queue);
        faults.beforeWrite = () => {
          if (refuses) {
            throw new Error('marker');
          }
        };
        return db;
      },
    });
    await captureLink(LINK);
    await press(onlyLine());
    refuses = true;

    await chooseInActionSheet('Retirer');

    expect(alertsShown()).toMatchObject([
      { title: 'Retrait impossible', message: 'La capture est toujours là. Réessaie.' },
    ]);
    expect(lines()).toHaveLength(1);
    expect(await app.captures.all()).toHaveLength(1);
  });

  test('« Annuler » changes nothing', async () => {
    const app = await start(offline);
    await captureLink(LINK);

    await press(onlyLine());
    await chooseInActionSheet('Annuler');
    await settle();

    expect(lines()).toHaveLength(1);
    expect(clipboardTexts()).toEqual([]);
    expect(await app.captures.all()).toHaveLength(1);
  });

  test('A capture whose sending started meanwhile is not removed', async () => {
    const app = await start(offline);
    await captureLink(LINK);
    await press(onlyLine());
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await backOnline(app);

    await chooseInActionSheet('Retirer');
    await settle();

    expect(lines()).toEqual(['Lien, example.com/a, Envoi…']);
    expect(received(app)).toHaveLength(1);
    await act(async () => held.release(writeAnswers.created(anItem())));
    await settle();
  });

  test('an image being sent offers nothing', async () => {
    const app = await start();
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await captureImage(app, 'a.webp');

    expect(lines()).toEqual(['Image · WebP · 0,1 Mo, Envoi…']);
    await press(onlyLine());

    expect(actionSheetsShown()).toEqual([]);
    expect(block().queryByRole('button')).toBeNull();
    await act(async () => held.release(writeAnswers.created(anItem())));
    await settle();
  });
});

describe('A refused capture says why', () => {
  test("A refusal shows the server's reason", async () => {
    const app = await start();
    app.writes.answer(
      writeAnswers.problem(400, 'urn:hippo:problem:invalid-url', "L'URL n'est pas valide."),
    );
    await captureLink(LINK);
    expect(block().getByText("Refusée : L'URL n'est pas valide.")).toBeVisible();

    await app.syncs({});

    expect(block().getByText("Refusée : L'URL n'est pas valide.")).toBeVisible();
    expect(received(app)).toHaveLength(1);
  });

  test('A refusal without a reason gives its status', async () => {
    const app = await start();
    app.writes.answer(writeAnswers.text(404, '<html>Not Found</html>'));

    await captureNote('Idée');

    expect(
      block().getByText('Refusée : Le serveur a refusé cette capture (HTTP 404).'),
    ).toBeVisible();
  });
});
