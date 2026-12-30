// The screens with nothing to show, or that cannot show it (app-shell, ink-drawings; the table of
// capture-and-states design D6), on the app's real routes.
import { screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { setFontScale } from '@/features/library/__fixtures__/entries';
import { aChoices } from '@/features/news/__fixtures__/builders';
import { openNews, page } from '@/features/news/__fixtures__/page';
import { anItem } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { inReview, pressCard, showReview } from '@/features/review/__fixtures__/review';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  inLibraryList,
  inTab,
  inTop,
  openList,
  press,
  pressTab,
  renderApp,
  settle,
  styleOf,
  typeSearch,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';

import tokens from './theme/tokens.json';
import {
  iconOf,
  isDrawingSilent,
  mascotsIn,
  readOf,
  stateIn,
  symbolsOf,
} from './__fixtures__/state';

const OUTAGES = ['noAnswer', 'tokenRefused', 'failed'] as const;
type Outage = (typeof OUTAGES)[number];
const ICONS: Record<Outage, string> = {
  noAnswer: 'icloud.slash',
  tokenRefused: 'key',
  failed: 'exclamationmark.triangle',
};

const syncAnswer = {
  noAnswer: answers.noAnswer(),
  tokenRefused: answers.status(401),
  failed: answers.status(500),
};
const answer = {
  noAnswer: writeAnswers.noAnswer(),
  tokenRefused: writeAnswers.problem(401),
  failed: writeAnswers.problem(500),
};

/** The screens that ask the server, each shown while it answers so; what its message is in. */
const ASKING = {
  'the library without any copy': async (outage: Outage) => {
    await renderApp({
      server: (server) => {
        server.fallback = () => syncAnswer[outage];
      },
    });
    await pressTab('library');
    return inTab('library');
  },
  'the review': async (outage: Outage) => {
    await showReview(answer[outage]);
    return inReview();
  },
  'the shopping list never received': async (outage: Outage) => showShopping(outage),
  '« Ta veille »': async (outage: Outage) => {
    await openNews(aChoices(), {
      prepare: (news) => {
        news.fallback = () => answer[outage];
      },
    });
    return page();
  },
};

const showShopping = async (outage: Outage) => {
  await renderApp({
    initialUrl: '/shopping',
    content: { items: [anItem()] },
    server: (server) => {
      server.fallback = () => syncAnswer[outage];
    },
  });
  return within(screen.getByTestId('shopping-list'));
};

const showEmptyLibrary = async () => {
  await renderApp({ content: {} });
  await openList({ kind: 'all' });
  return inLibraryList();
};
const showNoResult = async () => {
  await renderApp({ content: { items: [anItem({ title: 'Tarte' })] } });
  await openList({ kind: 'all' });
  await typeSearch('zanzibar');
  await settle(50);
  return inLibraryList();
};
const showNothingNew = async () => {
  await showReview(aReview());
  return inReview();
};
/** The last page of the cards of a review of one item, its mascot asleep. */
const showLastPage = async () => {
  await showReview(
    aReview({ items: [anItem({ title: 'Tarte', analyzed_at: '2026-12-07T02:00:00Z' })] }),
  );
  await pressCard('Bien rangé');
  // One second at a time: each step of the night starts once React has drawn the one before.
  for (let second = 0; second < 5; second += 1) {
    await settle(1_000);
  }
  return inReview();
};

/** The four places of the mascot, with what is written there. */
const PLACES = [
  {
    show: showEmptyLibrary,
    pose: 'awake',
    height: 112,
    title: 'Encore rien à ranger',
    texts: ['Partage un lien depuis Safari ou Instagram. Hippo le rangera cette nuit.'],
    button: 'Capturer',
  },
  {
    show: showLastPage,
    pose: 'asleep',
    // The one of the night, on the window of jest.
    height: 208,
    title: 'Tout est vu',
    texts: ['Tout est juste par défaut : corrige seulement ce qui est faux.'],
    button: 'Terminer la revue',
  },
  {
    show: showNothingNew,
    pose: 'asleep',
    height: 96,
    title: 'Rien de neuf',
    texts: ['Aucun élément rangé depuis ta dernière revue.'],
    button: null,
  },
  {
    show: showNoResult,
    pose: 'diving',
    height: 72,
    title: 'Aucun résultat',
    texts: ['Aucun élément ne contient tous ces mots.'],
    button: 'Effacer la recherche',
  },
] as const;

beforeEach(async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  // jest starts at an accessibility text size.
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('A screen with nothing to show says so in one form', () => {
  test('The same cause has the same icon everywhere', async () => {
    for (const outage of OUTAGES) {
      for (const show of Object.values(ASKING)) {
        const state = stateIn(await show(outage));
        expect(iconOf(state)).toBe(ICONS[outage]);
        expect(readOf(state).at(-1)).toEqual(['button', 'Réessayer']);
      }
    }
  });

  test('a list never received says why it is not', async () => {
    const reasons: Record<Outage, string> = {
      noAnswer:
        'Elle arrive avec la prochaine synchronisation. Vérifie que Tailscale est actif, puis réessaie.',
      tokenRefused: "Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli.",
      failed: "Hippo n'a pas pu copier ta bibliothèque.",
    };
    for (const outage of OUTAGES) {
      const list = await showShopping(outage);
      // On the sea of the list; what goes with it is under it (bare-screens design D2).
      expect(list.getByRole('header', { name: 'Liste pas encore reçue' })).toBeVisible();
      expect(readOf(stateIn(list))).toEqual([
        ['text', reasons[outage]],
        ['button', 'Réessayer'],
      ]);
    }
  });

  test('the reason of a list never received stays while it is asked again', async () => {
    let answer = answers.status(401);
    const app = await renderApp({
      initialUrl: '/shopping',
      content: { items: [anItem()] },
      server: (server) => {
        server.fallback = () => answer;
      },
    });
    const state = () => stateIn(within(screen.getByTestId('shopping-list')));
    expect(iconOf(state())).toBe(ICONS.tokenRefused);

    answer = answers.never();
    await press(within(state()).getByRole('button', { name: 'Réessayer' }));

    expect(app.engine.getState().kind).toBe('syncing');
    expect(iconOf(state())).toBe(ICONS.tokenRefused);
  });

  test('« Pas encore là » is a failure: the server answers without this page', async () => {
    await openNews(aChoices(), {
      prepare: (news) => {
        news.fallback = () => writeAnswers.problem(404);
      },
    });
    const state = stateIn(page());
    expect(iconOf(state)).toBe(ICONS.failed);
    expect(readOf(state)[0]).toEqual(['header', 'Pas encore là']);
  });

  test('« Ta veille » shows the same icon above the choices it can no longer change', async () => {
    for (const outage of OUTAGES) {
      const app = await openNews(aChoices());
      app.news.fallback = () => answer[outage];
      // Long enough to be read again when it is shown again.
      await settle(12 * 60_000);
      await pressTab('library');
      await pressTab('today');
      await settle();

      // Not a whole screen: what it says is above the choices.
      expect(page().queryByTestId('state-message')).toBeNull();
      expect(page().getByRole('button', { name: 'Réessayer' })).toBeVisible();
      expect(symbolsOf(page().getByTestId('stale-notice'))).toEqual([ICONS[outage]]);
    }
  });

  test('VoiceOver never meets a drawing: an icon, the mascot, nor what turns while it waits', async () => {
    expect(isDrawingSilent(stateIn(await ASKING['the review']('failed')))).toBe(true);
    expect(isDrawingSilent(stateIn(await showEmptyLibrary()))).toBe(true);

    await renderApp({ server: (server) => server.answer(answers.never()) });
    await pressTab('library');
    expect(isDrawingSilent(stateIn(inTab('library')))).toBe(true);
  });

  test('VoiceOver reads the title then the text', async () => {
    const refused = stateIn(await ASKING['the review']('noAnswer'));
    expect(readOf(refused)).toEqual([
      ['header', 'Pas de réseau'],
      [
        'text',
        'La revue se fait avec le serveur. Tes éléments restent lisibles dans la Bibliothèque.',
      ],
      ['button', 'Réessayer'],
    ]);

    // With the mascot too, which is there and says nothing.
    const library = await showEmptyLibrary();
    const empty = stateIn(library);
    expect(mascotsIn(library)).toHaveLength(1);
    expect(readOf(empty)).toEqual([
      ['header', 'Encore rien à ranger'],
      ['text', 'Partage un lien depuis Safari ou Instagram. Hippo le rangera cette nuit.'],
      ['button', 'Capturer'],
    ]);
  });

  test('What is no longer there is said in the same form', async () => {
    const gone = [
      ['/item/01JB8Z6Q4M1X2Y3Z4A99999999', "Cet élément n'est plus dans ta bibliothèque."],
      ['/editions/hier/1', "Cette édition n'est plus disponible."],
      ['/editions/hier', "Cette édition n'est plus disponible."],
      ['/follows/none', "Cette nouvelle suivie n'est plus disponible."],
      ['/news/feed/7', "Cette source n'existe plus."],
      ['/news/topic/7', "Ce thème n'existe plus."],
    ] as const;
    for (const [url, title] of gone) {
      await openNews(aChoices(), { url });

      const state = stateIn(inTop('today'));
      expect([url, iconOf(state)]).toEqual([url, 'questionmark.circle']);
      expect(readOf(state)).toEqual([['header', title]]);
      expect(isDrawingSilent(state)).toBe(true);
    }
  });

  test.each([
    [
      '/editions',
      [
        ['header', 'Aucun matin précédent.'],
        ['text', 'Hippo garde les éditions des 7\u00a0derniers\u00a0jours.'],
      ],
    ],
    [
      '/follows',
      [
        ['header', 'Aucune nouvelle suivie'],
        ['text', "Ouvre un événement de l'édition et touche «\u00a0Suivre\u00a0»."],
      ],
    ],
  ])('the empty list of %s says so in this form', async (url, read) => {
    await renderApp({ initialUrl: url, content: {}, follows: [] });

    const state = stateIn(inTop('today'));
    expect(iconOf(state)).toBe('newspaper');
    expect(readOf(state)).toEqual(read);
  });
});

describe('The mascot keeps to a few places', () => {
  test('The mascot is in its four places', async () => {
    for (const { show, pose, height, title } of PLACES) {
      const shown = await show();
      expect(shown.getByText(title)).toBeVisible();
      expect(mascotsIn(shown)).toEqual([{ pose, height }]);
    }
  });

  test("Aujourd'hui has one mascot", async () => {
    await renderApp({ content: {} });
    const today = inTab('today');

    expect(today.getByRole('header', { name: 'Rien à lire' })).toBeVisible();
    expect(mascotsIn(today)).toHaveLength(1);
    const scene = today.getByTestId('scene-mascot', { includeHiddenElements: true });
    expect(mascotsIn(within(scene))).toHaveLength(1);
    expect(iconOf(stateIn(today))).toBe('checkmark');
  });

  test('No error shows the mascot', async () => {
    for (const outage of ['noAnswer', 'tokenRefused'] as const) {
      for (const show of Object.values(ASKING)) {
        const shown = await show(outage);
        expect(iconOf(stateIn(shown))).not.toBeNull();
        expect(mascotsIn(shown)).toEqual([]);
      }
    }
  });

  test('nor does a wait: the first sync has its activity indicator', async () => {
    await renderApp({ server: (server) => server.answer(answers.never()) });
    await pressTab('library');

    const state = stateIn(inTab('library'));
    expect(readOf(state)[0]).toEqual(['header', 'Première synchronisation']);
    expect(iconOf(state)).toBeNull();
    expect(mascotsIn(inTab('library'))).toEqual([]);
  });

  test('At the accessibility text sizes the text comes alone', async () => {
    await setFontScale(3.571);
    for (const { show, title, texts, button } of PLACES) {
      const shown = await show();
      expect(mascotsIn(shown)).toEqual([]);
      for (const text of [title, ...texts]) {
        const written = shown.getByText(text);
        expect(written).toBeVisible();
        expect(written.props.numberOfLines).toBeUndefined();
      }
      if (button !== null) {
        expect(shown.getByRole('button', { name: button })).toBeVisible();
      }
    }
  });

  test('at these sizes, thinner sides and a smaller title leave a long word its room', async () => {
    const room = async () => {
      const state = stateIn(await showEmptyLibrary());
      const title = within(state).getByRole('header');
      return [styleOf(state).paddingHorizontal, styleOf(title).fontSize];
    };
    expect(await room()).toEqual([tokens.spacing.xl, tokens.titleSizes.subheading]);
    await setFontScale(3.571);
    expect(await room()).toEqual([tokens.spacing.sm, tokens.titleSizes.body]);
  });

  test("« Aujourd'hui » keeps the whole room of the screen in the button of an unknown link", async () => {
    await setFontScale(3.571);
    await renderApp({ content: {}, initialUrl: '/nowhere/at/all' });

    const around = screen.getByTestId('not-found-message');
    const { paddingHorizontal } = styleOf(stateIn(within(around)));
    expect(Number(styleOf(around).marginHorizontal) + Number(paddingHorizontal)).toBe(0);
  });

  test('« bibliothèque. » is whole in the title of an item that is gone, on a narrow iPhone', async () => {
    await setFontScale(3.571);
    await renderApp({ content: {}, initialUrl: '/item/01JB8Z6Q4M1X2Y3Z4A99999999' });

    const around = inTop('today').getByTestId('fiche-gone');
    const { paddingHorizontal } = styleOf(stateIn(within(around)));
    const sides =
      tokens.spacing.lg + Number(styleOf(around).marginHorizontal) + Number(paddingHorizontal);
    // 354.2 points at that size, in the font of the titles.
    expect(375 - 2 * sides).toBeGreaterThanOrEqual(355);
  });
});
