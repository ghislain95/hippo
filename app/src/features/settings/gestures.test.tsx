import { screen } from 'expo-router/testing-library';

import type { components } from '@/api/schema.gen';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { heldGestures } from '@/features/offline/gestures';
import { writeAnswers } from '@/testing/fakeWrites';
import { statsAnswers } from '@/testing/fakeStats';
import {
  inTab,
  press,
  renderApp,
  settle,
  textOf,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

jest.mock('expo-constants', () => ({ expoConfig: { version: '0.1.0' } }));

afterEach(tearDown);

type Gestures = components['schemas']['EditionGestures'];

const NOTE =
  "Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans l'écran de chaque événement.";
const UNSAVED = 'Réglage non enregistré\u00a0: serveur injoignable. Réessaie avec le réseau.';
const CHOICES = ['Lue ou non lue', 'Garder', 'Suivre', 'Pas pour moi', 'Aucune'];
const UNKNOWN = "Réglage illisible\u00a0: copie locale indisponible. Ferme puis rouvre l'appli.";

async function showSettings(options: AppOptions = {}): Promise<App> {
  const app = await renderApp({ content: {}, ...options });
  await press(inTab('today').getByRole('button', { name: 'Réglages' }));
  await settle(100);
  return app;
}

/** The row of a side in Réglages. */
const sideRow = (side: 'droite' | 'gauche') =>
  within(screen.getByTestId('settings-screen')).getByRole('button', {
    name: new RegExp(`^Glisser vers la ${side}`),
  });

/** What the row of a side says, after its name. */
const sideValue = (side: 'droite' | 'gauche') =>
  textOf(sideRow(side)).replace(`Glisser vers la ${side}`, '');

const choices = () => within(screen.getByTestId('gesture-choices'));

/** Every row of every table of the queue but its state. */
async function queuedRows(app: App): Promise<number> {
  const tables = await app.queueDb.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> 'queue_state'",
  );
  let count = 0;
  for (const { name } of tables) {
    const row = await app.queueDb.first<{ n: number }>(`SELECT count(*) AS n FROM "${name}"`);
    count += row?.n ?? 0;
  }
  return count;
}

describe('Réglages sets the swipes of the edition', () => {
  test('The defaults are shown', async () => {
    await showSettings();

    expect(sideValue('droite')).toBe('Lue ou non lue');
    expect(sideValue('gauche')).toBe('Pas pour moi');
    expect(sideRow('droite').props.accessibilityLabel).toBe(
      'Glisser vers la droite : Lue ou non lue',
    );
    expect(screen.getByText(NOTE)).toBeVisible();
  });

  test('The choice of a side checks the current one', async () => {
    const gestures: Gestures = { right: 'follow', left: 'dismiss' };
    await showSettings({ gestures });

    await press(sideRow('droite'));
    await settle();

    const listed = choices()
      .getAllByRole('button')
      .map((choice) => choice.props.accessibilityLabel as string);
    expect(listed).toEqual(CHOICES);
    expect(choices().getAllByRole('button', { selected: true }).map(textOf)).toEqual(['Suivre']);
  });
});

describe('A swipe setting is changed online only', () => {
  test('A side is changed', async () => {
    const app = await showSettings();

    await press(sideRow('droite'));
    await settle();
    await press(choices().getByRole('button', { name: 'Garder' }));
    await settle();

    expect(app.news.sent()).toEqual([
      ['PUT', '/api/news/gestures', { right: 'keep', left: 'dismiss' }],
    ]);
    expect(screen.queryByTestId('gesture-choices')).toBeNull();
    expect(sideValue('droite')).toBe('Garder');
    expect(sideValue('gauche')).toBe('Pas pour moi');
    // The list of the edition reads the copy: it follows at once.
    expect(await heldGestures(app.db)).toEqual({ right: 'keep', left: 'dismiss' });
  });

  test('A setting is not changed without network', async () => {
    const app = await showSettings({ news: (news) => news.answer(writeAnswers.noAnswer()) });

    await press(sideRow('gauche'));
    await settle();
    await press(choices().getByRole('button', { name: 'Suivre' }));
    await settle();

    expect(screen.getByText(UNSAVED)).toBeVisible();
    expect(choices().getAllByRole('button', { selected: true }).map(textOf)).toEqual([
      'Pas pour moi',
    ]);
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(sideValue('gauche')).toBe('Pas pour moi');
    expect(await heldGestures(app.db)).toEqual({ right: 'read', left: 'dismiss' });
    expect(await queuedRows(app)).toBe(0);
  });

  test('a setting the server refuses is not changed either', async () => {
    const app = await showSettings({ news: (news) => news.answer(writeAnswers.problem(400)) });

    await press(sideRow('droite'));
    await settle();
    await press(choices().getByRole('button', { name: 'Aucune' }));
    await settle();

    expect(screen.getByText(UNSAVED)).toBeVisible();
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(sideValue('droite')).toBe('Lue ou non lue');
    expect(await heldGestures(app.db)).toEqual({ right: 'read', left: 'dismiss' });
  });

  test('a refused token says the same as a refusal', async () => {
    const app = await showSettings({ news: (news) => news.answer(writeAnswers.problem(401)) });

    await press(sideRow('droite'));
    await settle();
    await press(choices().getByRole('button', { name: 'Garder' }));
    await settle();

    expect(screen.getByText(UNSAVED)).toBeVisible();
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(sideValue('droite')).toBe('Lue ou non lue');
    expect(await heldGestures(app.db)).toEqual({ right: 'read', left: 'dismiss' });
    expect(await queuedRows(app)).toBe(0);
  });

  test('one change at a time: while one waits, no side can be changed', async () => {
    const app = await showSettings();
    await press(sideRow('droite'));
    await settle();
    const held = app.news.hold();
    app.news.answer(held.answer);

    await press(choices().getByRole('button', { name: 'Garder' }));
    for (const choice of choices().getAllByRole('button')) {
      expect(choice).toBeDisabled();
    }
    await press(choices().getByRole('button', { name: 'Suivre' }));
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();
    await press(sideRow('gauche'));
    await settle();
    for (const choice of choices().getAllByRole('button')) {
      expect(choice).toBeDisabled();
    }
    await press(choices().getByRole('button', { name: 'Aucune' }));
    held.release(writeAnswers.ok({ right: 'keep', left: 'dismiss' }));
    await settle();

    expect(app.news.sent()).toEqual([
      ['PUT', '/api/news/gestures', { right: 'keep', left: 'dismiss' }],
    ]);
  });

  test('the current choice sends nothing', async () => {
    const app = await showSettings();

    await press(sideRow('gauche'));
    await settle();
    await press(choices().getByRole('button', { name: 'Pas pour moi' }));
    await settle();

    expect(app.news.sent()).toEqual([]);
    expect(screen.queryByTestId('gesture-choices')).toBeNull();
  });

  test('offline, the sides are disabled and say why', async () => {
    const app = await showSettings({
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
      stats: statsAnswers.noAnswer(),
    });

    expect(sideRow('droite')).toBeDisabled();
    expect(sideRow('droite').props.accessibilityHint).toBe('Disponible avec le réseau');
    expect(sideValue('droite')).toBe('Lue ou non lue');
    expect(screen.getByTestId('gestures-offline')).toHaveTextContent('Disponible avec le réseau');
    await press(sideRow('droite'));
    await settle();
    expect(screen.queryByTestId('gesture-choices')).toBeNull();
    expect(app.news.sent()).toEqual([]);
  });
});

describe('An unreadable copy does not change the swipe setting', () => {
  test('The setting cannot be changed from an unreadable copy', async () => {
    const app = await showSettings({ openDb: async () => null });

    for (const side of ['droite', 'gauche'] as const) {
      expect(sideRow(side)).toBeDisabled();
      expect(sideRow(side).props.accessibilityHint).toBe(UNKNOWN);
      expect(sideValue(side)).toBe('–');
    }
    expect(screen.getByTestId('gestures-unknown')).toHaveTextContent(UNKNOWN);
    await press(sideRow('droite'));
    await settle();
    expect(screen.queryByTestId('gesture-choices')).toBeNull();
    expect(app.news.sent()).toEqual([]);
  });

  test('a sheet opened on a copy that cannot be read lists no choice', async () => {
    const app = await renderApp({
      content: {},
      openDb: async () => null,
      initialUrl: '/gesture-side?side=right',
    });
    await settle(100);

    expect(screen.getByTestId('gestures-unknown')).toHaveTextContent(UNKNOWN);
    expect(screen.queryByTestId('gesture-choices')).toBeNull();
    expect(app.news.sent()).toEqual([]);
  });
});
