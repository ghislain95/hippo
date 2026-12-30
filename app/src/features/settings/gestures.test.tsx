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
type ItemGestures = components['schemas']['ItemGestures'];

const NOTE =
  "Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans l'écran de chaque événement.";
const UNSAVED = 'Réglage non enregistré\u00a0: serveur injoignable. Réessaie avec le réseau.';
const CHOICES = ['Lue ou non lue', 'Garder', 'Suivre', 'Pas pour moi', 'Aucune'];
const UNKNOWN = "Réglage illisible\u00a0: copie locale indisponible. Ferme puis rouvre l'appli.";
const ITEM_NOTE =
  "Les boutons sous le paquet font les mêmes actions. Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans la fiche.";
const ITEM_CHOICES = ['Lu ou non lu', 'Épingler', 'Annoter…', 'Corriger…', 'Aucune'];

/** Réglages open, both settings unfolded. */
async function showSettings(options: AppOptions = {}): Promise<App> {
  const app = await renderApp({ content: {}, ...options });
  await press(inTab('today').getByRole('button', { name: 'Réglages' }));
  await settle(100);
  for (const kind of ['edition', 'item'] as const) {
    expect(section(kind).queryByRole('button', { name: /^Glisser/ })).toBeNull();
    await press(title(kind));
    await settle();
  }
  return app;
}

type Kind = 'edition' | 'item';
const TITLES: Record<Kind, string> = {
  edition: "Gestes de l'édition",
  item: 'Gestes de «\u00a0À lire\u00a0»',
};

/** A section of the swipes in Réglages: « Gestes de l'édition », or « Gestes de « À lire » ». */
const section = (kind: Kind) =>
  within(within(screen.getByTestId('settings-screen')).getByTestId(`gestures-${kind}`));

/** The row that unfolds a section. */
const title = (kind: Kind) => section(kind).getByRole('button', { name: TITLES[kind] });

/** The row of a side in Réglages, in the section of the edition unless said. */
const sideRow = (side: 'droite' | 'gauche', kind: Kind = 'edition') =>
  section(kind).getByRole('button', { name: new RegExp(`^Glisser vers la ${side}`) });

/** What the row of a side says, after its name. */
const sideValue = (side: 'droite' | 'gauche', kind: Kind = 'edition') =>
  textOf(sideRow(side, kind)).replace(`Glisser vers la ${side}`, '');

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
    expect(await heldGestures(app.db, 'edition')).toEqual({ right: 'keep', left: 'dismiss' });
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
    expect(await heldGestures(app.db, 'edition')).toEqual({ right: 'read', left: 'dismiss' });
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
    expect(await heldGestures(app.db, 'edition')).toEqual({ right: 'read', left: 'dismiss' });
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
    expect(await heldGestures(app.db, 'edition')).toEqual({ right: 'read', left: 'dismiss' });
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
    expect(section('edition').getByTestId('gestures-offline')).toHaveTextContent(
      'Disponible avec le réseau',
    );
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
    expect(section('edition').getByTestId('gestures-unknown')).toHaveTextContent(UNKNOWN);
    await press(sideRow('droite'));
    await settle();
    expect(screen.queryByTestId('gesture-choices')).toBeNull();
    expect(app.news.sent()).toEqual([]);
  });

  test('a sheet opened on a copy that cannot be read lists no choice', async () => {
    const app = await renderApp({
      content: {},
      openDb: async () => null,
      initialUrl: '/gesture-side?kind=edition&side=right',
    });
    await settle(100);

    expect(screen.getByTestId('gestures-unknown')).toHaveTextContent(UNKNOWN);
    expect(screen.queryByTestId('gesture-choices')).toBeNull();
    expect(app.news.sent()).toEqual([]);
  });
});

describe('Réglages sets the swipes of « À lire »', () => {
  test('The defaults of « À lire » are shown', async () => {
    await showSettings();

    expect(title('item')).toHaveTextContent(TITLES.item);
    expect(title('item')).toBeExpanded();
    expect(sideValue('droite', 'item')).toBe('Lu ou non lu');
    expect(sideValue('gauche', 'item')).toBe('Épingler');
    expect(sideRow('gauche', 'item').props.accessibilityLabel).toBe(
      'Glisser vers la gauche : Épingler',
    );
    expect(section('item').getByText(ITEM_NOTE)).toBeVisible();
  });

  test('The choice of a side of « À lire » checks the current one', async () => {
    const itemGestures: ItemGestures = { right: 'correct', left: 'pin' };
    await showSettings({ itemGestures });

    await press(sideRow('droite', 'item'));
    await settle();

    const listed = choices()
      .getAllByRole('button')
      .map((choice) => choice.props.accessibilityLabel as string);
    expect(listed).toEqual(ITEM_CHOICES);
    expect(choices().getAllByRole('button', { selected: true }).map(textOf)).toEqual(['Corriger…']);
  });

  test('The rows of « À lire » are greyed offline', async () => {
    const app = await showSettings({
      itemGestures: { right: 'annotate', left: 'none' },
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
      stats: statsAnswers.noAnswer(),
    });

    for (const side of ['droite', 'gauche'] as const) {
      expect(sideRow(side, 'item')).toBeDisabled();
      expect(sideRow(side, 'item').props.accessibilityHint).toBe('Disponible avec le réseau');
    }
    expect(sideValue('droite', 'item')).toBe('Annoter…');
    expect(sideValue('gauche', 'item')).toBe('Aucune');
    expect(section('item').getByTestId('gestures-offline')).toHaveTextContent(
      'Disponible avec le réseau',
    );
    await press(sideRow('droite', 'item'));
    await settle();
    expect(screen.queryByTestId('gesture-choices')).toBeNull();
    expect(app.itemGestures.sent()).toEqual([]);
  });
});

describe('A swipe setting of « À lire » is changed online only', () => {
  test('A side of « À lire » is changed', async () => {
    const app = await showSettings();

    await press(sideRow('gauche', 'item'));
    await settle();
    await press(choices().getByRole('button', { name: 'Annoter…' }));
    await settle();

    expect(app.itemGestures.sent()).toEqual([
      ['PUT', '/api/item-gestures', { right: 'read', left: 'annotate' }],
    ]);
    expect(app.news.sent()).toEqual([]);
    expect(screen.queryByTestId('gesture-choices')).toBeNull();
    expect(sideValue('gauche', 'item')).toBe('Annoter…');
    expect(sideValue('droite', 'item')).toBe('Lu ou non lu');
    expect(sideValue('droite')).toBe('Lue ou non lue');
    expect(sideValue('gauche')).toBe('Pas pour moi');
    // The cards of « À lire » read the copy: they follow at once.
    expect(await heldGestures(app.db, 'item')).toEqual({ right: 'read', left: 'annotate' });
    expect(await heldGestures(app.db, 'edition')).toEqual({ right: 'read', left: 'dismiss' });
  });

  test('A setting of « À lire » is not changed without network', async () => {
    const app = await showSettings({
      itemGestureServer: (fake) => fake.answer(writeAnswers.noAnswer()),
    });

    await press(sideRow('droite', 'item'));
    await settle();
    await press(choices().getByRole('button', { name: 'Corriger…' }));
    await settle();

    expect(screen.getByText(UNSAVED)).toBeVisible();
    expect(choices().getAllByRole('button', { selected: true }).map(textOf)).toEqual([
      'Lu ou non lu',
    ]);
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(sideValue('droite', 'item')).toBe('Lu ou non lu');
    expect(await heldGestures(app.db, 'item')).toEqual({ right: 'read', left: 'pin' });
    expect(await queuedRows(app)).toBe(0);
  });

  test('one change at a time, whatever the setting', async () => {
    const app = await showSettings();
    await press(sideRow('droite'));
    await settle();
    const held = app.news.hold();
    app.news.answer(held.answer);
    await press(choices().getByRole('button', { name: 'Garder' }));
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();

    await press(sideRow('droite', 'item'));
    await settle();
    for (const choice of choices().getAllByRole('button')) {
      expect(choice).toBeDisabled();
    }
    await press(choices().getByRole('button', { name: 'Épingler' }));
    held.release(writeAnswers.ok({ right: 'keep', left: 'dismiss' }));
    await settle();

    expect(app.itemGestures.sent()).toEqual([]);
  });
});

describe('An unreadable copy does not change the swipe setting of « À lire »', () => {
  test('The setting of « À lire » cannot be changed from an unreadable copy', async () => {
    const app = await showSettings({ openDb: async () => null });

    for (const side of ['droite', 'gauche'] as const) {
      expect(sideRow(side, 'item')).toBeDisabled();
      expect(sideRow(side, 'item').props.accessibilityHint).toBe(UNKNOWN);
      expect(sideValue(side, 'item')).toBe('–');
    }
    expect(section('item').getByTestId('gestures-unknown')).toHaveTextContent(UNKNOWN);

    expect(app.itemGestures.sent()).toEqual([]);

    const sheet = await renderApp({
      openDb: async () => null,
      initialUrl: '/gesture-side?kind=item&side=right',
      relaunch: app,
    });
    await settle(100);

    expect(screen.getByTestId('gestures-unknown')).toHaveTextContent(UNKNOWN);
    expect(screen.queryByTestId('gesture-choices')).toBeNull();
    expect(sheet.itemGestures.sent()).toEqual([]);
  });
});

describe('The sheet of a side opens for a known setting only', () => {
  test.each([
    '/gesture-side?side=right',
    '/gesture-side?kind=library&side=right',
    '/gesture-side?kind=item&side=up',
  ])('%s goes back to Réglages', async (initialUrl) => {
    const app = await renderApp({ content: {}, initialUrl });
    await settle(100);

    expect(screen.queryByTestId('gesture-choices')).toBeNull();
    expect(app.pathname()).toBe('/settings');
  });
});
