// The screen of an event (story-screen, edition-redesign design D11): how it opens and marks the
// event read, who wrote its text, the tags of its sentences, its media, « Pas pour moi », the way to
// its neighbours, and how VoiceOver and the text sizes read it. On the app's real routes, a real
// copy and a real queue; every title and medium is fictitious.
import { fireEvent, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Linking } from 'react-native';

import { anEdition, type EditionStory } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureConsole } from '@/testing/captureConsole';
import { writeAnswers } from '@/testing/fakeWrites';
import { holdPress, liftPress } from '@/testing/press';
import {
  followLink,
  goBack,
  press,
  scrollCommands,
  setSafeArea,
  settle,
  styleOf,
  textOf,
  topBarItems,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import {
  articlesOf,
  aStory,
  DAY,
  focused,
  hasDot,
  pressUndo,
  setFontScale,
  showEdition,
  stories,
  story,
  storyTitles,
  titleColour,
  toastBottom,
  toastText,
  today,
  top,
} from './__fixtures__/edition';
import { accepts, refuses } from './__fixtures__/keep';

const nb = '\u00a0';
const { light } = tokens.colors;
const GONE = "Cette édition n'est plus disponible.";
const openURL = () => jest.mocked(Linking.openURL);
const plain = (text: string) => text.replaceAll(nb, ' ');

/** A server that does not answer the writes either. */
const silent: AppOptions['writes'] = (writes) => {
  writes.fallback = () => writeAnswers.noAnswer();
};
/** The marks waiting in the queue. */
const queued = async (app: App) =>
  (await app.marks.all()).map(({ storyId, field, value }) => ({ storyId, field, value }));
/**
 * The item at the right of the bar: what VoiceOver says it does, without the event it names, and
 * its symbol, the bar drawing the icon alone.
 */
const barText = () =>
  topBarItems('today').map(
    ({ accessibilityLabel, sfSymbolName }) =>
      `${accessibilityLabel?.split(',')[0]} (${sfSymbolName})`,
  );
const MARK_UNREAD = 'Marquer non lue (envelope.badge)';
const MARK_READ = 'Marquer lue (envelope.open)';
/** The title of the event shown. */
const shownTitle = () =>
  String(
    top()
      .getAllByRole('header')
      .map((node) => node.props.accessibilityLabel)
      .find((label) => label !== undefined),
  );
/** « 3 sur 9 » at the bottom; null without it. */
const placeShown = () => {
  const bar = top().queryByTestId('story-pager');
  const place = bar === null ? null : within(bar).queryByText(/ sur /);
  return place === null ? null : textOf(place);
};
const pager = (name: 'Précédente' | 'Suivante') =>
  within(top().getByTestId('story-pager')).queryByRole('button', {
    name: new RegExp(`^${name}, `),
  });
/** Whether what slides is under the edge of the screen. */
const isDown = (testID: string) => {
  const { transform } = styleOf(top().getByTestId(testID, { includeHiddenElements: true }));
  return (transform as [{ translateY: number }])[0].translateY > 0;
};
/** How many views of the page keep free the height of a bar, `height` points. */
const roomsOf = (height: number) =>
  top()
    .getByTestId('story-screen')
    .queryAll((node) => styleOf(node).height === height).length;
/** The texts of the tags of the sentences, in order. */
const tags = () =>
  top()
    .queryAllByTestId('source-tag')
    .map((tag) => plain(textOf(within(tag).getAllByText(/.+/)[0]!)));
/** Each article of the list of the media, and whether it is marked. */
const articleRows = () =>
  top()
    .queryAllByTestId('article-row')
    .map((row) => [String(row.props.accessibilityLabel), row.props.accessibilityState?.selected]);
type Host = ReturnType<ReturnType<typeof top>['getByTestId']>;

/** The test ids under `root`, in the order they are drawn. */
function testIdsIn(root: Host): string[] {
  const ids: string[] = [];
  const walk = (node: Host | string) => {
    if (typeof node === 'string') {
      return;
    }
    if (typeof node.props.testID === 'string') {
      ids.push(node.props.testID);
    }
    node.children.forEach(walk);
  };
  walk(root);
  return ids;
}
const tall = (node: Parameters<typeof styleOf>[0]) =>
  Number(styleOf(node).minHeight) >= tokens.sizes.target;

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  // Already a mock in React Native's jest setup, which `restoreAllMocks` does not empty.
  openURL().mockReset().mockResolvedValue(undefined);
});

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

describe('Touching a line opens the screen of its event', () => {
  test('An event opens on its own screen', async () => {
    const app = await showEdition({ general: stories(3) }, { writes: silent });
    scrollCommands();

    await press(story('Actualité 2'));
    expect(app.pathname()).toBe(`/editions/${DAY}/2`);
    expect(top().getByRole('header', { name: 'Actualité 2' })).toBeVisible();
    await goBack();

    expect(app.pathname()).toBe('/');
    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 2', 'Actualité 3']);
    // Nothing scrolled Aujourd'hui: the list is where it was left.
    expect(scrollCommands()).toEqual([]);
  });

  test('An event of an edition gone says so', async () => {
    const tenth = '2026-12-10';
    const app = await showEdition([anEdition(DAY), anEdition(tenth)], {
      initialUrl: `/editions/${tenth}/1`,
    });
    expect(top().getByRole('header', { name: `Arvenel au matin du ${tenth}` })).toBeVisible();

    app.clock.ms = Date.parse('2026-12-17T07:00:00+01:00');
    app.server.editions.kept = [anEdition(DAY)];
    await app.syncs({});

    expect(top().getByText(GONE)).toBeVisible();
    expect(top().queryByTestId('story-pager')).toBeNull();
    expect(barText()).toEqual([]);
  });
});

describe('Opening the screen marks the event read', () => {
  test('An event opened is read', async () => {
    const app = await showEdition({ general: stories(2) }, { writes: silent });

    await press(story('Actualité 1'));
    await settle();
    expect(barText()).toEqual([MARK_UNREAD]);
    await goBack();

    expect(hasDot('Actualité 1')).toBe(false);
    expect(titleColour('Actualité 1')).toBe(light.textMuted);
    expect(hasDot('Actualité 2')).toBe(true);
    expect(await queued(app)).toEqual([{ storyId: 1, field: 'read', value: true }]);
  });

  test('An event made unread on its screen stays unread', async () => {
    const app = await showEdition({ general: stories(2) });
    await press(story('Actualité 1'));
    await settle();

    await press(top().getByRole('button', { name: 'Marquer non lue, Actualité 1' }));
    await settle();
    expect(barText()).toEqual([MARK_READ]);
    // The bar says it: no message.
    expect(toastText()).toBeNull();
    await goBack();

    expect(hasDot('Actualité 1')).toBe(true);
    expect(await queued(app)).toEqual([{ storyId: 1, field: 'read', value: false }]);
  });

  test('A read event opened again sends nothing', async () => {
    const app = await showEdition({
      general: stories(2),
      story_states: [
        { id: 1, read: true, dismissed: false },
        { id: 2, read: false, dismissed: false },
      ],
    });

    await press(story('Actualité 1'));
    await settle();

    expect(barText()).toEqual([MARK_UNREAD]);
    expect(await queued(app)).toEqual([]);
  });

  test('an event of a server older than the marks is opened without a mark nor the envelope', async () => {
    const edition = anEdition(DAY, { general: stories(2) });
    const older = {
      ...edition,
      general: edition.general.map(({ id: _, ...rest }) => rest as EditionStory),
    };
    const app = await showEdition([older]);

    await press(story('Actualité 2'));
    await settle();

    expect(app.pathname()).toBe(`/editions/${DAY}/@1`);
    expect(barText()).toEqual([]);
    expect(top().queryByRole('button', { name: /^Pas pour moi/ })).toBeNull();
    expect(placeShown()).toBe('2 sur 2');
    expect(await queued(app)).toEqual([]);
  });
});

describe('The screen says who wrote the text', () => {
  test('A text of the AI says so, titles of the media too', async () => {
    await showEdition({
      general: [
        aStory('Arvenel', {
          articles: articlesOf('La Croix', 'Octet', 'La Dune'),
          sentences: [
            { text: 'Phrase 1.', kind: 'fact', sources: [1, 2] },
            { text: 'Phrase 2.', kind: 'fact', sources: [3] },
          ],
        }),
        aStory('Corval', { sentences: [] }),
      ],
    });
    const said = () => plain(textOf(within(top().getByTestId('written-by')).getByText(/.+/)));

    await press(story('Arvenel'));
    expect(said()).toBe(
      "Résumé rédigé par l'IA d'après 3 médias. Elle peut se tromper : chaque phrase renvoie à ses articles.",
    );
    await goBack();
    await press(story('Corval'));

    expect(said()).toBe("Titres des médias, sans texte de l'IA.");
  });
});

describe('Each sentence names its first medium and opens its media', () => {
  test('A sentence of three articles names one and counts the others', async () => {
    await showEdition({
      general: [
        aStory('Arvenel', {
          articles: [accepts('La Croix'), accepts('Octet'), accepts('La Dune')],
          sentences: [
            { text: 'Phrase 1.', kind: 'fact', sources: [1, 2] },
            { text: 'Phrase 2.', kind: 'fact', sources: [3] },
          ],
        }),
      ],
    });
    await press(story('Arvenel'));
    expect(tags()).toEqual(['La Croix +1', 'La Dune']);
    // Its label starts with what it shows, as Voice Control names it.
    expect(
      top()
        .getAllByTestId('source-tag')
        .map((tag) => plain(String(tag.props.accessibilityLabel))),
    ).toEqual(['La Croix +1, avec Octet', 'La Dune']);
    expect(articleRows()).toEqual([]);

    await press(top().getByRole('button', { name: /^La Croix.\+1, avec Octet$/ }));

    expect(articleRows()).toEqual([
      ["La Croix, Titre de La Croix, lu par l'IA", true],
      ["Octet, Titre de Octet, lu par l'IA", true],
      ["La Dune, Titre de La Dune, lu par l'IA", false],
    ]);
    expect(
      top().getByRole('button', { name: "Les 3 médias · 3 lus par l'IA" }).props.accessibilityState,
    ).toMatchObject({ expanded: true });
  });

  test('Two articles of one media count for one', async () => {
    await showEdition({
      general: [
        aStory('Arvenel', {
          articles: articlesOf('Octet', 'Octet'),
          sentences: [{ text: 'Phrase 1.', kind: 'fact', sources: [1, 2] }],
        }),
      ],
    });

    await press(story('Arvenel'));

    expect(tags()).toEqual(['Octet']);
  });
});

describe('The articles of the event are listed with what the AI did of them', () => {
  test('Each article says whether the AI read it', async () => {
    await showEdition({
      general: [aStory('Arvenel', { articles: [accepts('Octet'), refuses('Le Cap')] })],
    });
    await press(story('Arvenel'));

    await press(top().getByRole('button', { name: "Les 2 médias · 1 lu par l'IA" }));
    await press(top().getByRole('link', { name: /^Le Cap, / }));

    expect(articleRows()).toEqual([
      ["Octet, Titre de Octet, lu par l'IA", false],
      [`Le Cap, Titre de Le Cap, titre seul${nb}: son site refuse l'IA`, false],
    ]);
    expect(top().getByText("Lu par l'IA")).toBeVisible();
    expect(top().getByText(`Titre seul${nb}: son site refuse l'IA`)).toBeVisible();
    expect(openURL().mock.calls).toEqual([['https://lecap.example.com/a']]);
  });

  test('An event without text shows its titles and links', async () => {
    const media = Array.from({ length: 13 }, (_, i) => `Média ${i + 1}`);
    await showEdition({
      general: [aStory('Arvenel', { sentences: [], articles: articlesOf(...media) })],
    });

    await press(story('Arvenel'));

    for (const [i, name] of media.entries()) {
      expect(top().getByText(`Titre ${i + 1}`)).toBeVisible();
      expect(top().getByText(name)).toBeVisible();
    }
    await press(top().getByRole('link', { name: /^Média 13, Titre 13, / }));
    expect(openURL().mock.calls).toEqual([['https://exemple.test/13']]);
  });

  test('a server that does not tell what the AI may read says nothing of it', async () => {
    const { link_only: _, ...untold } = accepts('Octet');
    await showEdition({
      general: [aStory('Arvenel', { articles: [untold as ReturnType<typeof accepts>] })],
    });
    await press(story('Arvenel'));

    await press(top().getByRole('button', { name: 'Le média' }));

    expect(articleRows()).toEqual([['Octet, Titre de Octet', false]]);
    expect(within(top().getByTestId('media-list')).queryByText(/par l'IA/)).toBeNull();
  });
});

describe('« Précédente » and « Suivante » follow the edition without the dismissed events', () => {
  test('Suivante skips a dismissed event', async () => {
    const step = aStory('Port de Lorme', {
      follow: { id: '01JFOLLOW00000000000000001', since: '2026-12-14', previous: null },
    });
    const app = await showEdition({
      followed: [step],
      general: stories(3),
      story_states: [1, 2, 3, 4].map((id) => ({ id, read: id === 3, dismissed: id === 3 })),
    });

    await press(story('Port de Lorme'));
    const seen = [[shownTitle(), placeShown(), pager('Précédente') === null]];
    await press(pager('Suivante')!);
    seen.push([shownTitle(), placeShown(), pager('Précédente') === null]);
    await press(pager('Suivante')!);
    seen.push([shownTitle(), placeShown(), pager('Suivante') === null]);
    await goBack();

    expect(seen).toEqual([
      ['Port de Lorme', '1 sur 3', true],
      ['Actualité 1', '2 sur 3', false],
      ['Actualité 3', '3 sur 3', true],
    ]);
    expect(app.pathname()).toBe('/');
    expect(today().getByTestId('today-screen')).toBeVisible();
  });

  test('An event without neighbour nor place has no bar', async () => {
    await showEdition({
      general: [aStory('Arvenel')],
      story_states: [{ id: 1, read: true, dismissed: true }],
    });

    await followLink(`/editions/${DAY}/1`);
    await settle();

    expect(shownTitle()).toBe('Arvenel');
    expect(top().queryByTestId('story-pager', { includeHiddenElements: true })).toBeNull();
    expect(top().queryByTestId('page-fade', { includeHiddenElements: true })).toBeNull();
    expect(roomsOf(52)).toBe(0);
  });

  test('The bar of an event that loses its last neighbour goes down, and nothing moves', async () => {
    await setFontScale(1);
    const general = [aStory('Arvenel'), aStory('Corval')];
    const app = await showEdition({ general });
    await setSafeArea({ bottom: 34, height: 874 });
    // The other one is dismissed, and its message is still shown.
    await press(story('Corval'));
    await press(top().getByRole('button', { name: 'Pas pour moi, Corval' }));
    await settle();
    await press(story('Arvenel'));
    await settle();
    /** Whether the bar and its fade are down, and the room at the end of the text. */
    const bar = () => [isDown('story-pager-way'), isDown('page-fade'), roomsOf(52)];
    const underToast = () => toastBottom() - 34 - tokens.spacing.sm;
    expect([placeShown(), ...bar(), underToast()]).toEqual(['1 sur 1', false, false, 1, 52]);

    // Dismissed meanwhile on the other iPhone.
    const story_states = [1, 2].map((id) => ({ id, read: true, dismissed: true }));
    app.server.editions.kept = [anEdition(DAY, { general, story_states })];
    await app.syncs({});

    expect(shownTitle()).toBe('Arvenel');
    // It goes down as it was, and VoiceOver no longer meets it.
    expect([...bar(), underToast()]).toEqual([true, true, 1, 0]);
    expect(top().queryByText('1 sur 1')).toBeNull();
    expect(top().getByText('1 sur 1', { includeHiddenElements: true })).toBeTruthy();

    await pressUndo();
    await settle();

    expect(bar()).toEqual([false, false, 1]);
    expect(pager('Suivante')).toBeVisible();
  });

  test('Suivante crosses the folded events', async () => {
    const app = await showEdition({ general: stories(8), tech: stories(1, 'Outil') });
    expect(today().getByRole('button', { name: 'Voir les 2 autres' })).toBeVisible();

    await press(story('Actualité 6'));
    const seen = [];
    for (let i = 0; i < 3; i += 1) {
      await press(pager('Suivante')!);
      await settle();
      seen.push(shownTitle());
    }

    expect(seen).toEqual(['Actualité 7', 'Actualité 8', 'Outil 1']);
    expect(app.pathname()).toBe(`/editions/${DAY}/9`);
    expect(await queued(app)).toEqual(
      [6, 7, 8, 9].map((storyId) => ({ storyId, field: 'read', value: true })),
    );
  });
});

describe('The screen gives « Garder », « Suivre » and « Pas pour moi »', () => {
  test('A message still shown when an event is opened is above its bar', async () => {
    await showEdition({ general: stories(3) });
    await setSafeArea({ bottom: 34, height: 874 });
    await press(story('Actualité 2'));
    await press(top().getByRole('button', { name: 'Pas pour moi, Actualité 2' }));
    await settle();
    const usual = 34 + tokens.sizes.tabBar + tokens.spacing.sm;
    expect(toastBottom()).toBe(usual);

    await press(story('Actualité 3'));
    await settle();
    await fireEvent(top().getByTestId('story-pager'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 700, width: 402, height: 54 } },
    });
    expect(toastText()).toBe('Écartée.');
    // Right above the bar, without room for the tabs, which are not there.
    expect(toastBottom()).toBe(34 + 54 + tokens.spacing.sm);
    // The end of the text is not under the bar either.
    const free = (height: number) =>
      top()
        .getByTestId('story-screen')
        .queryAll((node) => styleOf(node).height === height);
    expect(free(54)).toHaveLength(1);

    await followLink('/library');
    expect(toastBottom()).toBe(usual);
  });

  test('what its bar covers does not count the tabs, which are not there', async () => {
    await showEdition({ general: stories(3) });
    await press(story('Actualité 2'));
    // iOS still counts them for the screens they were over.
    await setSafeArea({ bottom: 34, inTabs: 83, height: 874 });
    /** Where the bar is, how high the fade goes, what is left free under the text. */
    const places = () => [
      styleOf(top().getByTestId('story-pager')).bottom,
      styleOf(top().getByTestId('page-fade', { includeHiddenElements: true })).height,
      top()
        .getByTestId('story-screen')
        .queryAll((node) => styleOf(node).height === 52).length,
    ];
    const drawn = places();
    expect(drawn).toEqual([34, 34 + 52 + tokens.spacing.xxl, 1]);

    await fireEvent(top().getByTestId('story-pager'), 'layout', {
      nativeEvent: { layout: { x: 16, y: 788, width: 370, height: 52 } },
    });
    expect(places()).toEqual(drawn);
  });

  test('the media unfolded stop at the end of the screen, the tabs not counted', async () => {
    const media = [accepts('La Croix'), accepts('Octet')];
    await showEdition({ general: [aStory('Arvenel', { articles: media }), aStory('Corval')] });
    await press(story('Arvenel'));
    await setSafeArea({ bottom: 34, inTabs: 83, height: 874 });
    const page = top().getByTestId('story-screen');
    await fireEvent(page, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 402, height: 874 } },
    });
    await fireEvent(page, 'contentSizeChange', 402, 1_200);
    scrollCommands();

    await press(top().getAllByTestId('source-tag')[0]!);
    await fireEvent(top().getByTestId('media-list'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 900, width: 402, height: 200 } },
    });
    await settle();

    expect(scrollCommands()).toEqual([{ y: 1_200 + 34 - 874, animated: true }]);
  });

  test('An event is dismissed from its screen', async () => {
    const app = await showEdition({ general: stories(3) });
    await press(story('Actualité 2'));

    await press(top().getByRole('button', { name: 'Pas pour moi, Actualité 2' }));
    await settle();

    expect(app.pathname()).toBe('/');
    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 3']);
    expect(toastText()).toBe('Écartée.');
    await pressUndo();
    await settle();
    await settle();
    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 2', 'Actualité 3']);
  });

  test('« Garder » and « Suivre » come under the text, « Pas pour moi » after the media', async () => {
    await showEdition({ general: [aStory('Arvenel', { articles: [accepts('Octet')] })] });

    await press(story('Arvenel'));

    expect(
      testIdsIn(top().getByTestId('story-screen')).filter((id) =>
        ['story-body', 'keep-row', 'follow-box', 'media-list'].includes(id),
      ),
    ).toEqual(['story-body', 'keep-row', 'follow-box', 'media-list']);
    expect(top().getByRole('button', { name: 'Pas pour moi, Arvenel' })).toBeVisible();
  });
});

describe('Only web links are opened from the screen', () => {
  test('Another kind of link is not a link', async () => {
    const links = ['javascript:alert(1)', 'tel:15', 'HTTPS://octet.example.com/a'];
    const articles = articlesOf('Alpha', 'Beta', 'Gamma').map((article, i) => ({
      ...article,
      url: links[i]!,
    }));
    await showEdition({ general: [aStory('Arvenel', { articles })] });
    await press(story('Arvenel'));

    await press(top().getByRole('button', { name: /^Les 3 médias/ }));
    for (const name of ['Alpha', 'Beta', 'Gamma']) {
      await press(within(top().getByTestId('media-list')).getByText(name));
    }

    expect(
      top()
        .getAllByRole('link')
        .map((link) => link.props.accessibilityLabel),
    ).toEqual([`Gamma, Titre 3, titre seul${nb}: son site refuse l'IA`]);
    expect(openURL().mock.calls).toEqual([['HTTPS://octet.example.com/a']]);
  });

  test('A link that cannot be opened says so', async () => {
    const printed = captureConsole();
    openURL().mockRejectedValue(new Error('Unable to open URL: https://exemple.test/1'));
    const announced = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await showEdition({ general: [aStory('Arvenel', { sentences: [] })] });
    await press(story('Arvenel'));

    await press(top().getByRole('link', { name: /^Octet, Titre 1/ }));

    const text = "Impossible d'ouvrir l'article.";
    expect(top().getByRole('alert')).toHaveTextContent(text);
    expect(announced).toHaveBeenCalledWith(text);
    expect(printed()).not.toContain('exemple.test');

    openURL().mockResolvedValue(undefined);
    await press(top().getByRole('link', { name: /^Octet, Titre 1/ }));
    expect(top().queryByRole('alert')).toBeNull();
  });
});

describe('The screen is usable with VoiceOver and at any text size', () => {
  test('A tag and an article say where they go', async () => {
    await showEdition({
      general: [
        aStory('Arvenel', {
          articles: [
            accepts('La Croix'),
            { ...accepts('Octet'), title: 'Le marais gagne du terrain' },
          ],
          sentences: [{ text: 'Phrase 1.', kind: 'fact', sources: [1, 2] }],
        }),
      ],
    });
    await press(story('Arvenel'));
    const tag = top().getByTestId('source-tag');
    expect(plain(String(tag.props.accessibilityLabel))).toBe('La Croix +1, avec Octet');
    expect(tag.props.accessibilityHint).toBe('Montre ses articles.');

    await press(tag);

    expect(
      top().getByRole('link', { name: "Octet, Le marais gagne du terrain, lu par l'IA" }),
    ).toBeVisible();
    // VoiceOver goes to the list it unfolded.
    await settle(50);
    expect(focused().map(plain)).toContain("Les 2 médias · 2 lus par l'IA");
  });

  test('Every control of the screen is tall enough', async () => {
    const long = 'Arvenel : '.padEnd(280, 'un titre très long ').trim();
    await setFontScale(3.1);
    await showEdition({
      general: [
        aStory('Corval'),
        aStory(long, { articles: [accepts('Octet'), accepts('La Dune')] }),
        aStory('Valbrune'),
      ],
    });

    await press(story(long));

    const controls = [
      pager('Précédente')!,
      pager('Suivante')!,
      ...top().getAllByTestId('source-tag'),
      top().getByRole('button', { name: `Garder, ${long}` }),
      top().getByRole('button', { name: `Suivre, ${long}` }),
      top().getByRole('button', { name: `Pas pour moi, ${long}` }),
      top().getByRole('button', { name: /^Les 2 médias/ }),
    ];
    for (const control of controls) {
      expect(tall(control)).toBe(true);
    }
    // The envelope is an item of the native bar, which iOS draws 44 points high.
    expect(topBarItems('today')).toEqual([
      expect.objectContaining({
        type: 'button',
        sfSymbolName: 'envelope.badge',
        accessibilityLabel: `Marquer non lue, ${long}`,
      }),
    ]);
    expect(top().getByText(long).props.numberOfLines).toBeUndefined();
  });

  test('The bar of an event stays low with a large text', async () => {
    await setFontScale(3.118);
    await showEdition({ general: stories(3) });
    await press(story('Actualité 2'));

    const bar = within(top().getByTestId('story-pager'));
    expect(bar.getAllByText(/./).map(textOf)).toEqual(['2 sur 3']);
    // The colour of the texts: the muted one is not read well enough on dark glass.
    expect(styleOf(bar.getByText('2 sur 3')).color).toBe(light.text);
    const [previous, next] = [pager('Précédente')!, pager('Suivante')!];
    expect([previous, next].map((button) => button.props.accessibilityLabel)).toEqual([
      'Précédente, Actualité 1',
      'Suivante, Actualité 3',
    ]);
    const symbol = (button: Host) =>
      button.queryAll(({ props }) => 'symbolName' in props || 'name' in props)[0]?.props.name;
    expect([previous, next].map(symbol)).toEqual(['chevron.left', 'chevron.right']);

    await setFontScale(1);
    expect(bar.getAllByText(/./).map(textOf)).toEqual(['Précédente', '2 sur 3', 'Suivante']);
  });

  test('at the largest standard size, its names hold on one line', async () => {
    await setFontScale(1.353);
    await showEdition({ general: stories(3) });
    await press(story('Actualité 2'));

    const pill = styleOf(within(top().getByTestId('story-pager')).getByTestId('glass'));
    const { gap, paddingHorizontal } = styleOf(pager('Précédente')!);
    /** What the longest place leaves to each side, on a screen of 402 points (San Francisco). */
    const place = 76;
    const side =
      (402 -
        2 * tokens.spacing.lg -
        2 * Number(pill.paddingHorizontal) -
        2 * Number(pill.gap) -
        place) /
      2;
    const [chevron, name] = [15 * 1.353, 102];
    expect(chevron + Number(gap) + name + 2 * Number(paddingHorizontal)).toBeLessThan(side);
  });

  test.each([
    ['shrinks', false, { transform: [{ scale: 0.97 }], opacity: 1 }],
    ['is paler with reduced motion', true, { transform: undefined, opacity: 0.6 }],
  ])('the button pressed in the bar %s, alone', async (_name, reduced, pressed) => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);
    await showEdition({ general: stories(3) });
    await press(story('Actualité 2'));
    await settle();
    const looks = (name: 'Précédente' | 'Suivante') => {
      const { transform, opacity } = styleOf(pager(name)!);
      return { transform, opacity };
    };
    const atRest = looks('Précédente');
    expect(atRest.opacity).toBe(1);
    const pill = () => within(top().getByTestId('story-pager')).getByTestId('glass');
    const ground = styleOf(pill());

    await holdPress(pager('Suivante')!);

    expect(looks('Suivante')).toEqual(pressed);
    expect(looks('Précédente')).toEqual(atRest);
    // The pill is not a button.
    expect(styleOf(pill())).toEqual(ground);
    expect(pill().props.isInteractive).not.toBe(true);
    await liftPress(pager('Suivante')!);
    await settle();
    expect(shownTitle()).toBe('Actualité 3');
  });

  test('The focus follows Suivante', async () => {
    await showEdition({ general: stories(2) });
    await press(story('Actualité 1'));
    await settle(50);
    focused();

    await press(pager('Suivante')!);
    await settle(50);

    expect(focused()).toEqual(['Actualité 2']);
  });
});
