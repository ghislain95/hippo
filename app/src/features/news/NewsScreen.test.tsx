// The page « Ta veille » (news-choices-screen): its two sides, and what it does without network.
// On the app's real routes, with a fake server that holds the choices.
import { screen } from 'expo-router/testing-library';
import { onlineManager } from '@tanstack/react-query';
import { AccessibilityInfo } from 'react-native';

import { tearDown } from '@/features/offline/__fixtures__/harness';
import { problem } from '@/testing/fakeNews';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  goBack,
  press,
  pressTab,
  settle,
  textOf,
  topTitle,
  within,
  type App,
} from '@/testing/renderApp';

import {
  aChoices,
  aFeed,
  aGeneralFeed,
  aTopic,
  failing,
  fiveTopics,
  silent,
  sixteenTopics,
} from './__fixtures__/builders';
import {
  announced,
  button,
  appInBackground,
  groupUnder,
  isOn,
  openNews,
  page,
  pageTexts,
  pressSources,
  queryButton,
  queryRow,
  row,
  switchOf,
} from './__fixtures__/page';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const BUSY = 'Un changement était déjà en cours. Refais ce geste.';
const NEXT = 'Un changement compte dès la prochaine édition.';

describe('The page shows the same links from two sides', () => {
  test('The topics come before those proposed', async () => {
    await openNews(
      aChoices({
        topics: fiveTopics(),
        feeds: [aGeneralFeed(1, 'La Dune'), aGeneralFeed(2, 'Le Cap', failing(3))],
        proposed: sixteenTopics(),
      }),
    );

    expect(topTitle('today')).toBe('Ta veille');
    expect(page().getByText(NEXT)).toBeVisible();
    expect(groupUnder('Actualités')).toEqual([
      'Actualité générale',
      '2 sources',
      '1 ne répond plus',
    ]);
    const names = (group: string) =>
      groupUnder(group).filter((text) => sixteenTopics().some(({ name }) => name === text));
    expect(names('Ce que tu suis')).toEqual(fiveTopics().map(({ name }) => name));
    expect(names('Proposés par Hippo')).toEqual(
      sixteenTopics()
        .slice(5)
        .map(({ name }) => name),
    );
    const texts = pageTexts();
    expect(texts.indexOf('Ce que tu suis')).toBeLessThan(texts.indexOf('Proposés par Hippo'));
    expect(page().getByText('0,41 $ sur 1,50 $')).toBeVisible();
    expect(page().getByText(/Au plafond, l'édition donne les titres seuls/)).toBeVisible();
  });

  test('The sources tell who uses them', async () => {
    await openNews(
      aChoices({
        topics: [aTopic(1, 'Java', [1, 4, 5]), aTopic(2, 'Vélo', [1])],
        feeds: [
          aFeed(1, 'Zinc'),
          aFeed(2, 'Seule', { status: 'unused' }),
          aFeed(3, 'Arrêtée', { status: 'cut' }),
          aFeed(4, 'Panne', failing(3)),
          aFeed(5, 'Muette', silent(99)),
          aGeneralFeed(6, 'La Dune'),
        ],
      }),
    );

    await pressSources();

    expect(page().getByText(NEXT)).toBeVisible();
    expect(groupUnder('À regarder')).toEqual(['Panne', 'Java', 'Ne répond plus depuis 3 jours']);
    expect(groupUnder('Actualités')).toEqual(['1 source', 'La Dune']);
    expect(groupUnder('Utilisées par tes thèmes')).toEqual([
      'Muette',
      'Java',
      'Rien de neuf depuis 99 jours',
      'Zinc',
      'Java, Vélo',
    ]);
    expect(groupUnder('Sans thème')).toEqual([
      'Seule',
      "Sans aucun thème, une source n'est plus lue.",
    ]);
    expect(groupUnder('Coupées')).toEqual(['Arrêtée']);
    expect(row('Ajouter une source')).toBeEnabled();
  });

  test('A source used by every topic is told shortly', async () => {
    await openNews(aChoices({ topics: fiveTopics([1]), feeds: [aFeed(1, 'Zinc')] }));

    await pressSources();

    expect(groupUnder('Utilisées par tes thèmes')).toEqual(
      expect.arrayContaining(['Zinc', 'Tes 5 thèmes']),
    );
  });

  test('a source that has just failed is not told as failing', async () => {
    const feed = aFeed(1, 'Zinc', { failing_since: '2026-12-17T06:00:00Z', failure: 'status' });
    await openNews(aChoices({ topics: [aTopic(1, 'Java', [1])], feeds: [feed] }));

    await pressSources();

    expect(page().queryByText('À regarder')).toBeNull();
    expect(page().queryByText(/Ne répond plus/)).toBeNull();
  });

  test('a user who follows nothing can create a topic and add a source', async () => {
    await openNews(aChoices({ proposed: sixteenTopics() }));

    expect(row('Créer un thème')).toBeEnabled();
    await pressSources();
    expect(row('Ajouter une source')).toBeEnabled();
  });

  /** The plus of a side, on the line of its title. */
  const plusBeside = (title: string, name: string) => {
    const line = page().getByTestId('plus-heading');
    expect(within(line).getByRole('header', { name: title })).toBeVisible();
    return within(line).getByRole('button', { name });
  };
  /** The titles and the buttons of the page, in the order of VoiceOver. */
  const order = () =>
    page()
      .getAllByRole(/^(header|button)$/)
      .map((node) => String(node.props.accessibilityLabel ?? textOf(node)));

  test('Each side has its plus beside its title', async () => {
    const app = await openNews(
      aChoices({
        topics: fiveTopics([1]),
        feeds: [aFeed(1, 'Zinc'), aFeed(2, 'Panne', failing(3)), aGeneralFeed(3, 'La Dune')],
      }),
    );

    const create = plusBeside('Ce que tu suis', 'Créer un thème');
    expect(create).toHaveStyle({ minWidth: 44, minHeight: 44 });
    expect(page().queryByText('Créer un thème')).toBeNull();
    const first = order().findIndex((name) => name.startsWith(fiveTopics()[0]!.name));
    expect(order().indexOf('Créer un thème')).toBe(order().indexOf('Ce que tu suis') + 1);
    expect(order().indexOf('Créer un thème')).toBeLessThan(first);
    await press(create);
    expect(app.pathname()).toBe('/news-topic');
    await press(button('Annuler'));
    await settle();

    await pressSources();
    const add = plusBeside('Tes sources', 'Ajouter une source');
    expect(add).toHaveStyle({ minWidth: 44, minHeight: 44 });
    expect(page().queryByText('Ajouter une source')).toBeNull();
    const shown = order();
    const at = shown.indexOf('Tes sources');
    expect(shown.slice(at, at + 3)).toEqual(['Tes sources', 'Ajouter une source', 'À regarder']);
    await press(add);
    expect(app.pathname()).toBe('/news-feed');
  });

  test('A side with nothing says what to do', async () => {
    await openNews(aChoices({ proposed: sixteenTopics() }));

    plusBeside('Ce que tu suis', 'Créer un thème');
    expect(groupUnder('Ce que tu suis')[0]).toBe(
      'Tu ne suis aucun thème. Touche + pour en créer un.',
    );
    await pressSources();
    plusBeside('Tes sources', 'Ajouter une source');
    expect(groupUnder('Tes sources')).toEqual([
      "Tu n'as aucune source. Touche + pour en ajouter une.",
    ]);
  });
});

const oneTopic = () =>
  aChoices({
    topics: [aTopic(1, 'Java', [1, 2])],
    feeds: [aFeed(1, 'Zinc'), aFeed(2, 'Cuivre')],
    proposed: sixteenTopics(),
  });

/** The page read, the server stopped, then the page opened again from Aujourd'hui. */
async function reopenedOffline(): Promise<App> {
  const app = await openNews(oneTopic());
  app.news.networkOff = true;
  await settle(12 * 60_000);
  await pressTab('library');
  await pressTab('today');
  await settle();
  return app;
}

describe('The choices are changed online only', () => {
  test('Offline, the page is read and not changed', async () => {
    await reopenedOffline();

    expect(page().getByText('Hors ligne')).toBeVisible();
    expect(page().getByText(/Choix lus il y a 12 min\./)).toBeVisible();
    expect(row('Créer un thème')).toBeDisabled();
    expect(row('Bourse et investissement')).toBeDisabled();

    await press(row('Java'));
    await settle();
    expect(page().getByText('Hors ligne')).toBeVisible();
    expect(switchOf('Zinc')).toBeDisabled();
    await press(switchOf('Zinc'));

    expect(isOn(switchOf('Zinc'))).toBe(true);
    expect(alertsShown()).toEqual([]);
  });

  test('Offline the plus is greyed', async () => {
    const app = await reopenedOffline();

    for (const name of ['Créer un thème', 'Ajouter une source']) {
      expect(row(name)).toBeDisabled();
      expect(row(name).props.accessibilityState).toMatchObject({ disabled: true });
      await press(row(name));
      await settle();
      expect(app.pathname()).toBe('/news');
      await pressSources();
    }
  });

  test('back online, « Réessayer » turns the gestures on again', async () => {
    const app = await reopenedOffline();
    const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
    focus.mockClear();
    app.news.networkOff = false;

    await press(button('Réessayer'));
    await settle();

    expect(page().queryByText('Hors ligne')).toBeNull();
    expect(row('Créer un thème')).toBeEnabled();
    expect(focus.mock.calls.filter(([, event]) => event === 'focus')).toHaveLength(1);
    expect(app.news.sent()).toEqual([]);
  });

  test('Offline since the launch, the page says so', async () => {
    const app = await openNews(oneTopic(), {
      prepare: (news) => {
        news.networkOff = true;
      },
    });

    expect(page().getByText('Hors ligne')).toBeVisible();
    expect(page().getByText('Ta veille se règle quand le NAS répond.')).toBeVisible();
    expect(queryRow('Java')).toBeNull();

    app.news.networkOff = false;
    await press(button('Réessayer'));
    await settle();

    expect(page().queryByText('Hors ligne')).toBeNull();
    expect(row('Java')).toBeVisible();
  });

  test('a server that never answers is given up after ten seconds', async () => {
    const app = await openNews(oneTopic(), {
      prepare: (news) => news.answer(writeAnswers.never()),
    });
    expect(page().getByText('Lecture de ta veille…')).toBeVisible();

    await settle(10_000);

    expect(page().getByText('Hors ligne')).toBeVisible();
    expect(app.news.requests[0]?.aborted).toBe(true);
  });

  test('A change without answer is undone', async () => {
    const app = await openNews(oneTopic(), { url: '/news/topic/1' });
    app.news.answer(writeAnswers.never());

    await press(switchOf('Zinc'));
    expect(isOn(switchOf('Zinc'))).toBe(false);
    await settle(15_000);

    expect(isOn(switchOf('Zinc'))).toBe(true);
    expect(alertsShown().at(-1)?.title).toBe('Pas de réseau');
    await settle(60_000);
    expect(app.news.sent()).toEqual([['DELETE', '/api/news/topics/1/feeds/1', null]]);
  });

  test('A NAS not up to date says so', async () => {
    await openNews(oneTopic(), {
      prepare: (news) => {
        news.fallback = () => writeAnswers.problem(404);
      },
    });

    expect(
      page().getByText('Cette page arrive avec la prochaine mise à jour du NAS.'),
    ).toBeVisible();
  });

  test('Two changes are not sent together', async () => {
    const app = await openNews(oneTopic(), { url: '/news/topic/1' });
    const held = app.news.hold();
    app.news.answer(held.answer);

    await press(switchOf('Zinc'));
    expect(page().queryByText(BUSY)).toBeNull();
    announced();
    await press(switchOf('Cuivre'));

    expect(app.news.sent()).toHaveLength(1);
    // At once, and read by VoiceOver: the switch pressed has gone back.
    expect(page().getByText(BUSY)).toBeVisible();
    expect(announced()).toEqual([BUSY]);
    expect(isOn(switchOf('Zinc'))).toBe(false);
    expect(isOn(switchOf('Cuivre'))).toBe(true);

    held.release(problem(409, 'news-limit', 'La veille lit 120 sources au plus.'));
    await settle();

    expect(page().queryByText('Envoi au serveur…')).toBeNull();
    // Still there once the first one is answered, then gone.
    expect(page().getByText(BUSY)).toBeVisible();
    await settle(4_000);
    expect(page().queryByText(BUSY)).toBeNull();
    expect(isOn(switchOf('Zinc'))).toBe(true);
    expect(alertsShown().at(-1)?.message).toBe('La veille lit 120 sources au plus.');
  });

  test('a change is sent even when the iPhone is said to be offline', async () => {
    const app = await openNews(oneTopic(), { url: '/news/topic/1' });
    onlineManager.setOnline(false);
    try {
      await press(switchOf('Zinc'));
      await settle();
      // Never kept for later, as TanStack would do.
      expect(app.news.sent()).toHaveLength(1);
      expect(isOn(switchOf('Zinc'))).toBe(false);
    } finally {
      onlineManager.setOnline(true);
    }
  });

  test('a change that waits is announced once, by the screen shown', async () => {
    const app = await openNews(oneTopic());
    await press(row('Java'));
    await settle();
    await press(row('Ajouter une source'));
    await settle();
    await goBack();
    const announced = jest.mocked(AccessibilityInfo.announceForAccessibility);
    announced.mockClear();
    app.news.answer(writeAnswers.never());

    await press(switchOf('Zinc'));
    await settle();

    expect(announced.mock.calls).toEqual([['Envoi au serveur…']]);
    // Told as well by the screen opened meanwhile, where a press would do nothing.
    await goBack();
    await settle();
    // The time it takes to come up.
    await settle();
    expect(page().getByText('Envoi au serveur…')).toBeVisible();
  });

  test('choices read again by themselves do not take the focus of VoiceOver', async () => {
    const app = await reopenedOffline();
    app.news.networkOff = false;
    await press(button('Réessayer'));
    await settle();
    app.news.networkOff = true;
    await pressTab('library');
    await pressTab('today');
    await settle();
    expect(page().getByText('Hors ligne')).toBeVisible();
    const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
    focus.mockClear();
    app.news.networkOff = false;

    await pressTab('library');
    await pressTab('today');
    await settle();

    expect(page().queryByText('Hors ligne')).toBeNull();
    expect(focus).not.toHaveBeenCalled();
  });

  test('a token refused and a server in error are not told as a lack of network', async () => {
    await openNews(oneTopic(), {
      prepare: (news) => {
        news.fallback = () => writeAnswers.problem(500);
      },
    });

    expect(page().queryByText('Hors ligne')).toBeNull();
    expect(page().getByText("Le NAS n'a pas pu répondre")).toBeVisible();
    expect(queryButton('Réessayer')).toBeEnabled();
  });
});

describe('back from the background', () => {
  const HOUR = 60 * 60_000;
  const reads = (app: App) => app.news.requests.filter(({ method }) => method === 'GET').length;

  test('Choices of more than an hour are read again', async () => {
    const { comeBackAfter } = appInBackground();
    const app = await openNews(oneTopic());
    await press(row('Java'));
    await settle();
    const before = reads(app);

    await comeBackAfter(HOUR - 60_000);
    expect(reads(app)).toBe(before);
    await comeBackAfter(120_000);

    // Once, whatever the number of screens below.
    expect(reads(app)).toBe(before + 1);
  });

  test('not while a change waits, nor under a sheet', async () => {
    const { comeBackAfter } = appInBackground();
    const app = await openNews(oneTopic(), { url: '/news/topic/1' });
    const held = app.news.hold();
    app.news.answer(held.answer);
    await press(switchOf('Zinc'));
    const before = reads(app);
    await comeBackAfter(2 * HOUR);
    expect(reads(app)).toBe(before);
    held.release(writeAnswers.noContent());
    await settle();

    await press(row('Ajouter une source'));
    await settle();
    const under = reads(app);
    await comeBackAfter(2 * HOUR);
    expect(reads(app)).toBe(under);
  });
});

test('a screen opened by a link has the first screen below it, one that is nothing the page', async () => {
  const app = await openNews(oneTopic(), { url: '/news/topic/abc' });

  expect(app.pathname()).toBe('/news');
  await goBack();
  expect(app.pathname()).toBe('/');
  expect(screen.queryByText('Ta veille')).toBeNull();
});
