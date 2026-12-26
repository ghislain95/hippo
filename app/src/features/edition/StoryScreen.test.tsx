// The screen of an event (story-screen, edition-redesign design D11): how it opens and marks the
// event read, who wrote its text, the tags of its sentences, its media, what its bar leaves free, and
// how VoiceOver and the text sizes read it. The cards themselves are in `StoryCards.test.tsx`, their
// actions in `cardBar.test.tsx`. On the app's real routes, a real copy and a real queue; every title and medium
// is fictitious.
import { fireEvent, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Linking, StyleSheet } from 'react-native';

import { anEdition } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureConsole } from '@/testing/captureConsole';
import { turnBy } from '@/testing/cards';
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
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import {
  articlesOf,
  aStory,
  DAY,
  focused,
  hasDot,
  setFontScale,
  showEdition,
  stories,
  story,
  storyTitles,
  swipe,
  titleColour,
  toastBottom,
  toastText,
  top,
} from './__fixtures__/edition';
import { accepts, control, refuses } from './__fixtures__/keep';
import { GONE, madeUnread, placeShown, queued, silent, way } from './__fixtures__/story';

const nb = '\u00a0';
const { light } = tokens.colors;
const openURL = () => jest.mocked(Linking.openURL);
const plain = (text: string) => text.replaceAll(nb, ' ');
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
    expect(top().queryByTestId('action-bar')).toBeNull();
    expect(topBarItems('today')).toEqual([]);
  });
});

describe('Opening the screen marks the event read', () => {
  test('An event opened is read', async () => {
    const app = await showEdition({ general: stories(2) }, { writes: silent });

    await press(story('Actualité 1'));
    await settle();
    expect(madeUnread()).toBe(false);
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

    await press(control('Non lue'));
    await settle();
    expect(madeUnread()).toBe(true);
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

    expect(madeUnread()).toBe(false);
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

describe('What floats at the bottom leaves the card whole', () => {
  test('A message still shown when an event is opened is above its bar', async () => {
    await showEdition({ general: stories(3) });
    await setSafeArea({ bottom: 34, height: 874 });
    await swipe('Actualité 2', 'left');
    await settle();
    const usual = 34 + tokens.sizes.tabBar + tokens.spacing.sm;
    expect(toastBottom()).toBe(usual);

    await press(story('Actualité 3'));
    await settle();
    await fireEvent(top().getByTestId('action-bar'), 'layout', {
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
      styleOf(top().getByTestId('action-bar')).bottom,
      styleOf(top().getByTestId('page-fade', { includeHiddenElements: true })).height,
      top()
        .getByTestId('story-screen')
        .queryAll((node) => styleOf(node).height === 52).length,
    ];
    const drawn = places();
    expect(drawn).toEqual([34, 34 + 52 + tokens.spacing.xxl, 1]);

    await fireEvent(top().getByTestId('action-bar'), 'layout', {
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
    // Its text ends above the home indicator, and not above the tabs, which are away.
    const { paddingBottom } = StyleSheet.flatten(page.props.contentContainerStyle);
    expect(paddingBottom).toBe(tokens.spacing.lg + 34);
    await fireEvent(page, 'contentSizeChange', 402, 1_200);
    scrollCommands();

    await press(top().getAllByTestId('source-tag')[0]!);
    await fireEvent(top().getByTestId('media-list'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 900, width: 402, height: 200 } },
    });
    await settle();

    expect(scrollCommands()).toEqual([{ y: 1_200 - 874, animated: true }]);

    // Where the text is longer, they come to the top of the card.
    await fireEvent(page, 'contentSizeChange', 402, 2_400);
    await press(top().getAllByTestId('source-tag')[0]!);
    await settle();
    expect(scrollCommands()).toEqual([{ y: 900 - tokens.spacing.sm, animated: true }]);
  });

  test('what is kept and followed is told under the text, before the media', async () => {
    const story1 = aStory('Arvenel', { articles: [refuses('Octet')] });
    await showEdition({ general: [story1] });

    await press(story('Arvenel'));

    const card = top().getByTestId('story-screen');
    expect(
      testIdsIn(card).filter((id) =>
        ['story-body', 'keep-row', 'follow-box', 'media-list'].includes(id),
      ),
    ).toEqual(['story-body', 'keep-row', 'follow-box', 'media-list']);
    // Its actions are in the bar alone.
    expect(within(card).queryByRole('button', { name: /, Arvenel$/ })).toBeNull();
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
      ...top().getAllByTestId('source-tag'),
      ...['Garder', 'Suivre', 'Pas pour moi', 'Non lue'].map((name) =>
        top().getByRole('button', { name: `${name}, ${long}` }),
      ),
      top().getByRole('button', { name: /^Les 2 médias/ }),
    ];
    for (const control of controls) {
      expect(tall(control)).toBe(true);
    }
    // Its place is an item of the native bar, which iOS draws 44 points high.
    expect(placeShown()).toBe('2 sur 3');
    expect(top().getByText(long).props.numberOfLines).toBeUndefined();
  });

  test('The focus follows Suivante', async () => {
    await showEdition({ general: stories(2) });
    await press(story('Actualité 1'));
    await settle(50);
    focused();

    await turnBy(way('Suivante')!);

    expect(focused()).toEqual(['Actualité 2']);
  });
});
