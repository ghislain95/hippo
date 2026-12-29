// What follows a changed note (RG-26, RG-33, RG-63, RG-155, capture-note design D17, D21): a new
// analysis offered where the server would take one, never started alone, and sent after the note.
// On the app's real routes.
import { act, fireEvent, screen } from 'expo-router/testing-library';

import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { anItem, aPassage, lastPage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureConsole } from '@/testing/captureConsole';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  chooseFromMenu,
  press,
  pressAlertButton,
  settle,
  within,
  type App,
} from '@/testing/renderApp';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const QUESTION = "Relancer l'analyse avec cette note ?";
const TONIGHT = 'Cette nuit';
const NOW = 'Maintenant, plein tarif';
const LATER = 'Plus tard';

const fiche = () => within(screen.getByTestId('fiche-scroll'));
const pressEvent = { stopPropagation: () => undefined, nativeEvent: {} };
const titles = () => alertsShown().map(({ title }) => title);

const aLink = (overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), {
    title: 'Conférence Go',
    user_note: 'à lire',
    read_status: 'read',
    read_progress: 1,
    read_at: '2026-11-25T08:00:00Z',
    ...overrides,
  });

/** The fiche of an item, on a server that keeps the note it receives and takes any analysis. */
const opened = (item: Item) => {
  let held = item;
  return openFiche([item], {
    server: (server) => {
      server.fallback = () => answers.page(lastPage({ items: [held] }, 'T2'));
    },
    writes: (writes) => {
      writes.fallback = ({ body }) => {
        if (body !== null) {
          held = { ...held, user_note: (body as { user_note: string | null }).user_note };
        }
        return writeAnswers.ok(held);
      };
    },
  });
};

async function change(text: string): Promise<void> {
  await chooseFromMenu('Ma note');
  await fireEvent.changeText(screen.getByLabelText('Ma note'), text);
  await press(screen.getByRole('button', { name: 'Enregistrer' }));
  await settle();
}

const received = (app: App) =>
  app.writes.requests.map(({ method, path, body }) =>
    method === 'POST' ? path.replace('/api/items/', '') : body,
  );
const NOTE = { user_note: 'cherche le prix', user_note_bases: ['à lire'] };

describe('A changed note offers a new analysis, and starts none', () => {
  test('Cette nuit queues the item after its note', async () => {
    const item = aLink();
    const app = await opened(item);

    await change('cherche le prix');
    expect(alertsShown()).toEqual([
      expect.objectContaining({
        title: QUESTION,
        message: 'La fiche sera remplacée et la lecture reprendra au début.',
      }),
    ]);
    expect(alertsShown()[0]?.buttons.map(({ text, style }) => [text, style])).toEqual([
      [TONIGHT, 'default'],
      [NOW, 'default'],
      [LATER, 'cancel'],
    ]);
    // Kept and shown already, the sheet closed: the question is about the analysis alone.
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(fiche().getByText('cherche le prix')).toBeVisible();
    await pressAlertButton(TONIGHT);
    await settle();

    expect(received(app)).toEqual([NOTE, `${item.id}/retry`]);
    expect(titles()).toEqual([QUESTION]);
  });

  test('its question says what the user wrote that goes down', async () => {
    const item = aLink();
    const summary = { path: 'summary', text: (item.fiche as { summary: string }).summary };
    await opened({ ...item, passages: [aPassage(item, summary, 'Autrement.')] });
    await change('cherche le prix');
    expect(alertsShown()[0]!.message).toMatch(
      /au début\. Ton passage descend dans «\sNoté par toi\s»\.$/,
    );
  });

  test('Maintenant analyses at once without a second question', async () => {
    const item = aLink();
    const app = await opened(item);
    await change('cherche le prix');
    const held = app.writes.hold();
    app.writes.answer(held.answer);

    await pressAlertButton(NOW);
    await settle(1_000);

    // Minutes, for a reel: the fiche says it, though its sheet is closed.
    expect(fiche().getByText('Analyse en cours…')).toBeVisible();
    const syncs = app.server.requests.length;
    held.release(writeAnswers.ok({ ...item, analyzed_at: '2026-12-03T09:00:00Z' }));
    await settle(1_000);

    expect(received(app)).toEqual([NOTE, `${item.id}/analyze`]);
    expect(titles()).toEqual([QUESTION]);
    expect(app.server.requests.length).toBeGreaterThan(syncs);
    expect(fiche().queryByText('Analyse en cours…')).toBeNull();
  });

  test('two presses on Enregistrer before the next drawing keep one note and ask once', async () => {
    const item = aLink();
    const app = await opened(item);
    const kept = jest.spyOn(app.engine, 'writeItem');
    await chooseFromMenu('Ma note');
    await fireEvent.changeText(screen.getByLabelText('Ma note'), 'cherche le prix');
    const save = screen.getByRole('button', { name: 'Enregistrer' });

    await act(async () => {
      for (let press = 0; press < 2; press += 1) {
        save.props.onClick(pressEvent);
      }
    });
    await settle();

    expect(kept).toHaveBeenCalledTimes(1);
    expect(titles()).toEqual([QUESTION]);
    expect(app.pathname()).toBe(`/item/${item.id}`);
  });

  test('Plus tard sends the note only', async () => {
    const app = await opened(aLink());

    await change('cherche le prix');
    await pressAlertButton(LATER);
    await settle(20_000);

    expect(received(app)).toEqual([NOTE]);
    expect(titles()).toEqual([QUESTION]);
  });

  const bare = { title: 'Conférence Go', user_note: 'à lire' };
  test.each<[string, Item]>([
    ['a private item', aLink({ is_private: true })],
    ['one kept as a link', anItem({ ...bare, status: 'extracted', link_only: true })],
    ['one not analysed yet', anItem({ ...bare, status: 'extracted' })],
    ["one in tonight's batch", aLink({ status: 'submitted' })],
    ['one queued again for tonight', aLink({ status: 'extracted' })],
    ['one whose analysis failed', anItem({ ...bare, status: 'failed' })],
  ])('Nothing is asked where an analysis cannot be: %s', async (_what, item) => {
    const app = await opened(item);

    await change('cherche le prix');
    await settle(20_000);

    expect(alertsShown()).toEqual([]);
    expect(received(app)).toEqual([NOTE]);
  });

  test('Nothing is asked where an analysis cannot be: an analysed one offline', async () => {
    const app = await openFiche([aLink()], {
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
      writes: (writes) => {
        writes.networkOff = true;
      },
    });

    await change('cherche le prix');
    expect(alertsShown()).toEqual([]);

    app.writes.networkOff = false;
    app.writes.fallback = () => writeAnswers.ok({});
    app.server.fallback = () => answers.page(lastPage({}, 'T2'));
    await act(() => app.engine.sync());
    await settle(20_000);
    expect(alertsShown()).toEqual([]);
    expect(received(app)).toEqual([NOTE]);
  });

  test.each(['à lire', ' à lire \n'])('an unchanged note asks nothing (%j)', async (text) => {
    await opened(aLink());

    await change(text);

    expect(alertsShown()).toEqual([]);
  });

  test('a first note, and a note cleared, are changed notes', async () => {
    const app = await opened(aLink({ user_note: null }));
    await change('cherche le prix');
    await pressAlertButton(LATER);
    await change('');

    expect(titles()).toEqual([QUESTION, QUESTION]);
    expect(received(app)[0]).toEqual({ user_note: 'cherche le prix', user_note_bases: [null] });
  });

  test('a note refused while the question is shown stops the analysis', async () => {
    const app = await opened(aLink());
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await change('cherche le prix');
    const [question] = alertsShown();
    held.release(writeAnswers.problem(400));
    await settle(1_000);
    await act(async () => {
      question?.buttons.find(({ text }) => text === NOW)?.onPress?.();
    });
    await settle(20_000);

    expect(received(app)).toEqual([NOTE]);
    expect(titles()).toEqual([QUESTION, "Une modification n'a pas pu être appliquée"]);
  });

  test('an analysis already under way is said, and none is sent', async () => {
    const app = await opened(aLink());
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await chooseFromMenu('Réanalyser maintenant');
    await pressAlertButton('Réanalyser');

    await change('cherche le prix');
    await pressAlertButton(TONIGHT);

    expect(titles().at(-1)).toBe('Une analyse est déjà en cours, réessaie plus tard.');
    held.release(writeAnswers.ok({}));
    await settle(1_000);
    expect(received(app).filter((sent) => typeof sent === 'string')).toHaveLength(1);
  });

  // With the requests: « The sheet and the requests log nothing », in logs.test.tsx.
  test('the sheet and its analysis log nothing', async () => {
    const printed = captureConsole();
    const app = await opened(aLink({ user_note: 'mot secret' }));
    app.writes.fallback = () => writeAnswers.problem(500);

    await change('cherche confidentiel');
    await pressAlertButton(NOW);
    await settle(15_000);

    expect(titles().at(-1)).toBe('Tes modifications ne sont pas encore arrivées au serveur.');
    for (const word of ['secret', 'confidentiel', 'Conférence']) {
      expect(printed()).not.toContain(word);
    }
  });
});
