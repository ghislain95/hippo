// « Trouvé sur le web » (RG-143, RG-145, web-supplement design D13): what the web adds to a fiche, the
// way to each page, its removal with the network. On the app's real routes, the copy on a real
// SQLite; the tools, their sites and their sentences are invented.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, Linking, StyleSheet } from 'react-native';

import { row as shelfRow } from '@/features/classification/__fixtures__/shelves';
import { focused } from '@/features/edition/__fixtures__/edition';
import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import {
  aCategory,
  aWebSupplement,
  beforeWebSupplements,
  lastPage,
  type Item,
  type WebSupplement,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureConsole } from '@/testing/captureConsole';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  chooseAction,
  chooseFromMenu,
  ficheProgress,
  goBack,
  inLibraryList,
  inTop,
  layOutFiche,
  layOutSections,
  openList,
  press,
  pressAlertButton,
  screenText,
  scrollCommands,
  scrollFiche,
  settle,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import { plainSpaces } from './texts';

const HEADING = 'Trouvé sur le web';
const RELATED = 'Dans tes autres fiches';
const ORIGIN = "Recherché et écrit par l'IA le 22 décembre 2026";
const LICENCE = 'Orane est sous licence MIT.';
const REMOVE = 'Retirer ce qui a été trouvé sur le web';
const REMOVED = 'Ce qui a été trouvé sur le web est retiré';
const NEEDS_NETWORK = 'Disponible avec le réseau';
const LINK_FAILED = "Impossible d'ouvrir le lien.";
const NO_ANSWER = 'Retrait impossible : serveur injoignable. Réessaie avec le réseau.';

type Source = WebSupplement['sentences'][number]['sources'][number];

/** The fiche on top of the library's stack: the one below it stays mounted. */
const fiche = () => within(inTop('library').getByTestId('fiche-scroll'));
const siteLink = (name: string) => fiche().getByRole('link', { name });
const siteLinks = () => fiche().queryAllByRole('link', { name: /^Source : / });
/** The text a site is drawn with: its first one holds the others. */
const textOfLink = (link: Parameters<typeof screenText>[0]) =>
  plainSpaces(screenText(link).split('\n')[0] ?? '');
const removeButton = () => fiche().getByRole('button', { name: REMOVE });
const linesShown = () => screenText(inTop('library').getByTestId('fiche-scroll')).split('\n');

const anItemRead = (overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), {
    title: 'Installer Orane',
    read_status: 'read',
    read_progress: 1,
    ...overrides,
  });
/** « Installer Orane », its licence found on the web. */
const aCompletedItem = (overrides: Partial<Item> = {}) =>
  anItemRead({ web_supplement: aWebSupplement(), ...overrides });

const citedFrom = (...sources: Source[]) =>
  aCompletedItem({ web_supplement: aWebSupplement({ sentences: [{ text: LICENCE, sources }] }) });

/** `item` and the newer « Orane sur un NAS », linked as the server answers them. */
function linked(item: Item): Item[] {
  const newer = anItemRead({ title: 'Orane sur un NAS' });
  const adds = 'Donne la commande de sauvegarde.';
  return [
    { ...item, related: [{ item_id: newer.id, relation: 'completed_by', adds }] },
    { ...newer, related: [{ item_id: item.id, relation: 'completes', adds }] },
  ];
}

const offline: Pick<AppOptions, 'server' | 'writes'> = {
  server: (server) => {
    server.fallback = () => answers.noAnswer();
  },
  writes: (writes) => {
    writes.networkOff = true;
  },
};

const removals = (app: App) =>
  app.writes.requests.filter((request) => request.method === 'DELETE').map(({ path }) => path);
const syncsOf = (app: App) => app.server.requests.length;
const alertTitles = () => alertsShown().map(({ title }) => title);

/** Asks to remove the supplement, then answers the confirmation. */
async function remove(answer = 'Retirer'): Promise<void> {
  await press(removeButton());
  await pressAlertButton(answer);
  await settle();
}

/** What VoiceOver was told since the last call. */
function announced(): string[] {
  const { mock } = jest.mocked(AccessibilityInfo.announceForAccessibility);
  const texts = mock.calls.map(([text]) => text);
  mock.calls.length = 0;
  return texts;
}

const openFromList = (title: string) =>
  press(inLibraryList().getByRole('button', { name: new RegExp(`^${title}, `) }));

beforeEach(() => {
  jest.mocked(Linking.openURL).mockReset().mockResolvedValue(undefined);
});

afterEach(async () => {
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
  await tearDown();
});

describe('The fiche shows what was found on the web, apart', () => {
  test('A supplement is shown below the fiche', async () => {
    await openFiche([aCompletedItem()]);

    expect(fiche().getByRole('header', { name: HEADING })).toBeVisible();
    for (const text of [ORIGIN, LICENCE, 'Source : orane.example']) {
      expect(fiche().getByText(text)).toBeVisible();
    }
    // Apart: neither in the template nor above « Lu ✓ ».
    expect(within(fiche().getByTestId('fiche-template')).queryByText(HEADING)).toBeNull();
    const lines = linesShown();
    expect(lines.indexOf(HEADING)).toBeGreaterThan(lines.indexOf('Lu ✓'));
    expect(lines.indexOf('Lu ✓')).toBeGreaterThan(-1);
  });

  test('A sentence with several pages names them all', async () => {
    await openFiche([
      citedFrom(
        { site: 'orane.example', url: 'https://orane.example/licence' },
        { site: 'tyl.example', url: 'https://tyl.example/orane' },
      ),
    ]);

    expect(siteLinks().map(textOfLink)).toEqual(['Sources : orane.example', 'tyl.example']);
    // Under the sentence they are the sources of.
    const lines = linesShown();
    expect(lines.indexOf('tyl.example')).toBeGreaterThan(lines.indexOf(LICENCE));
  });

  test('The web comes before the other fiches', async () => {
    await openFiche(linked(aCompletedItem({ annotations: 'À relire.' })));

    const lines = linesShown();
    const places = [genericExample().key_points.at(-1) ?? '', HEADING, RELATED, 'Mes annotations'];
    expect(lines).toEqual(expect.arrayContaining(places));
    const order = places.map((text) => lines.indexOf(text));
    expect(order).toEqual(order.toSorted((a, b) => a - b));
  });

  test.each([
    ['without supplement', anItemRead()],
    ['of an older server or copy', beforeWebSupplements(anItemRead())],
  ])('An item without supplement shows no block (%s)', async (_name, item) => {
    await openFiche([item]);

    expect(fiche().getByTestId('fiche-template')).toBeVisible();
    expect(fiche().getByRole('button', { name: "Ouvrir l'original" })).toBeVisible();
    expect(fiche().queryByText(HEADING)).toBeNull();
  });

  test('An item without fiche shows no supplement', async () => {
    await openFiche([
      aCompletedItem({ fiche: undefined, status: 'failed', read_status: 'to_read' }),
    ]);

    expect(fiche().getByText('Analyse en échec')).toBeVisible();
    expect(fiche().queryByText(HEADING)).toBeNull();
  });

  test('A private item shows the supplement it has', async () => {
    await openFiche([aCompletedItem({ is_private: true })]);

    expect(fiche().getByText(LICENCE)).toBeVisible();
    expect(siteLinks()).toHaveLength(1);
  });

  test('nothing is cut, however long, and every control is large enough', async () => {
    const host = (letter: string) => `${`${letter.repeat(61)}.`.repeat(4)}ex`.padStart(253, letter);
    const hosts = ['a', 'b', 'c'].map(host);
    const sentences = Array.from({ length: 6 }, (_, index) => ({
      text: `${index + 1} `.padEnd(299, 'mot ') + '.',
      sources: hosts.map((site) => ({ site, url: `https://${site}/${index}` })),
    }));
    await openFiche([aCompletedItem({ web_supplement: aWebSupplement({ sentences }) })]);

    expect(hosts.map((site) => site.length)).toEqual([253, 253, 253]);
    const texts = [
      HEADING,
      ORIGIN,
      'Retirer',
      ...sentences.map(({ text }) => text.replaceAll(/\s+/g, ' ')),
    ];
    for (const text of texts) {
      expect(fiche().getByText(text).props.numberOfLines).toBeUndefined();
    }
    expect(siteLinks()).toHaveLength(18);
    for (const control of [...siteLinks(), removeButton()]) {
      const { minHeight, minWidth, maxWidth } = StyleSheet.flatten(control.props.style);
      expect(Number(minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
      expect(Number(minWidth)).toBeGreaterThanOrEqual(tokens.sizes.target);
      // A long name goes to the next line inside the card, never out of it.
      expect(maxWidth).toBe('100%');
    }
    for (const site of siteLinks()) {
      for (const text of within(site).getAllByText(/./)) {
        expect(text.props.numberOfLines).toBeUndefined();
      }
    }
  });

  test('a sentence can be selected, and does nothing when it is pressed', async () => {
    await openFiche([aCompletedItem()]);

    const sentence = fiche().getByText(LICENCE);
    expect(sentence.props.selectable).toBe(true);
    await press(sentence);

    expect(jest.mocked(Linking.openURL)).not.toHaveBeenCalled();
  });
});

describe('A site opens its page', () => {
  test('A site opens its page', async () => {
    await openFiche([aCompletedItem()], offline);

    await press(fiche().getByText('orane.example'));

    expect(jest.mocked(Linking.openURL).mock.calls).toEqual([['https://orane.example/licence']]);
    expect(fiche().queryByText(LINK_FAILED)).toBeNull();
  });

  test('A page that cannot be opened is said', async () => {
    jest.mocked(Linking.openURL).mockRejectedValueOnce(new Error('Unable to open URL'));
    await openFiche([aCompletedItem()]);

    await press(siteLinks()[0]!);
    expect(fiche().getByText(LINK_FAILED)).toBeVisible();

    // Said of the last press only.
    await press(siteLinks()[0]!);
    expect(fiche().queryByText(LINK_FAILED)).toBeNull();
  });

  test('An address that is not a web page is not opened', async () => {
    await openFiche([citedFrom({ site: 'orane.example', url: 'javascript:alert(1)' })]);

    expect(fiche().getByText(LICENCE)).toBeVisible();
    expect(fiche().getByText('Source : orane.example')).toBeVisible();
    expect(siteLinks()).toEqual([]);
    await press(fiche().getByText('Source : orane.example'));
    expect(jest.mocked(Linking.openURL)).not.toHaveBeenCalled();
  });

  test('A site is read as a link', async () => {
    await openFiche([aCompletedItem()]);

    expect(siteLink('Source : orane.example, ouvre le navigateur')).toBeVisible();
  });

  test('Two pages of the same site are told apart', async () => {
    await openFiche([
      citedFrom(
        { site: 'orane.example', url: 'https://orane.example/licence' },
        { site: 'orane.example', url: 'https://orane.example/prix' },
        { site: 'tyl.example', url: 'https://tyl.example/' },
      ),
    ]);

    for (const name of ['orane.example (1)', 'orane.example (2)', 'tyl.example']) {
      expect(screen.getByText(name, { normalizer: plainSpaces })).toBeVisible();
    }
    await press(siteLink('Source : orane.example, page 2 sur 2, ouvre le navigateur'));
    await press(siteLink('Source : orane.example, page 1 sur 2, ouvre le navigateur'));

    expect(jest.mocked(Linking.openURL).mock.calls).toEqual([
      ['https://orane.example/prix'],
      ['https://orane.example/licence'],
    ]);
  });
});

describe('The table of contents lists what the fiche really shows', () => {
  const contentsRows = () =>
    within(screen.getByTestId('contents-scroll')).getAllByRole('button', { name: /./ });
  const titles = () => contentsRows().map((row) => String(row.props.accessibilityLabel));
  const threeSections = {
    ...genericExample(),
    sections: ['Un', 'Deux', 'Trois'].map((heading) => ({
      heading,
      body: `Le texte de ${heading}.`,
    })),
  };

  test('What was found on the web has its line', async () => {
    await openFiche(linked(aCompletedItem({ fiche: threeSections, annotations: 'À relire.' })));
    await layOutFiche({ templateBottom: 3_000, templateTop: 300 });
    await layOutSections(
      { web: 3_100, related: 3_400, annotations: 3_800 },
      { contentHeight: 6_000 },
    );
    await press(screen.getByRole('button', { name: /^Sommaire, / }));
    expect(titles().at(-4)).toMatch(/^Trois, /);
    expect(titles().slice(-3)).toEqual([HEADING, RELATED, 'Mes annotations']);
    scrollCommands();
    focused();

    await press(contentsRows().at(-3)!);
    await settle(1_000);

    expect(scrollCommands()).toEqual([expect.objectContaining({ y: 3_100 - 11 })]);
    expect(focused()).toEqual([HEADING]);
  });

  test('A supplement just removed has no line', async () => {
    const app = await openFiche(linked(aCompletedItem({ fiche: threeSections })));
    app.writes.answer(writeAnswers.noContent());
    app.server.answer(answers.never());
    await remove();

    await press(screen.getByRole('button', { name: /^Sommaire, / }));

    expect(titles().at(-2)).toMatch(/^Trois, /);
    expect(titles().at(-1)).toBe(RELATED);
  });
});

describe('The supplement moves nothing in the fiche', () => {
  test('A supplement that comes while reading moves nothing', async () => {
    const item = anItemRead({ read_status: 'in_progress', read_progress: 0.1 });
    const app = await openFiche([item], {
      writes: (writes) => {
        writes.fallback = () => writeAnswers.ok(item);
      },
    });
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(1_100);
    await settle(5_000);
    const recorded = app.writes.requests.map((request) => request.body);
    expect(recorded).toEqual([{ read_progress: 0.5 }]);
    scrollCommands();
    announced();
    expect(fiche().queryByText(HEADING)).toBeNull();

    await app.syncs({
      items: [{ ...item, read_progress: 0.5, web_supplement: aWebSupplement() }],
    });

    expect(fiche().getByText(HEADING)).toBeVisible();
    expect(within(fiche().getByTestId('fiche-template')).queryByText(HEADING)).toBeNull();
    expect(ficheProgress()).toBe(50);
    expect(scrollCommands()).toEqual([]);
    expect(announced()).toEqual([]);
    expect(fiche().queryByText('Lu ✓')).toBeNull();
    await settle(5_000);
    expect(app.writes.requests.map((request) => request.body)).toEqual(recorded);
  });

  test('a supplement searched again takes the place of the former one', async () => {
    const item = aCompletedItem();
    const app = await openFiche([item]);
    jest.mocked(Linking.openURL).mockRejectedValueOnce(new Error('Unable to open URL'));
    await press(siteLinks()[0]!);
    expect(fiche().getByText(LINK_FAILED)).toBeVisible();

    await app.syncs({
      items: [
        {
          ...item,
          web_supplement: aWebSupplement({
            searched_at: '2027-02-01T09:00:00Z',
            sentences: [
              {
                text: 'Orane 3 est sortie.',
                sources: [{ site: 'tyl.example', url: 'https://tyl.example/3' }],
              },
            ],
          }),
        },
      ],
    });

    expect(fiche().queryByText(LICENCE)).toBeNull();
    expect(fiche().getByText('Orane 3 est sortie.')).toBeVisible();
    // The page of the former sentence did not open, not this one's.
    expect(fiche().queryByText(LINK_FAILED)).toBeNull();
    expect(fiche().getByText("Recherché et écrit par l'IA le 1er février 2027")).toBeVisible();
  });
});

describe('The supplement is removed from the fiche, with the network', () => {
  test('A confirmed removal takes the supplement away', async () => {
    const item = aCompletedItem();
    const app = await openFiche([item]);
    app.writes.answer(writeAnswers.noContent());
    // The sync after it never ends: the copy still holds the supplement.
    app.server.answer(answers.never());
    const syncs = syncsOf(app);

    await press(removeButton());
    const [alert] = alertsShown();
    expect(alert).toEqual(
      expect.objectContaining({
        title: 'Retirer ce qui a été trouvé sur le web ?',
        message:
          'La fiche reste. Hippo ne cherchera plus sur internet pour cet élément, même après une nouvelle analyse.',
      }),
    );
    expect(alert?.buttons.map((button) => [button.text, button.style])).toEqual([
      ['Annuler', 'cancel'],
      ['Retirer', 'destructive'],
    ]);
    expect(removals(app)).toEqual([]);
    await pressAlertButton('Retirer');
    await settle();

    expect(removals(app)).toEqual([`/api/items/${item.id}/web-supplement`]);
    expect(fiche().queryByText(HEADING)).toBeNull();
    expect(fiche().getByTestId('fiche-template')).toBeVisible();
    expect(syncsOf(app)).toBe(syncs + 1);
  });

  test('the removal is said to VoiceOver, which has nowhere to go', async () => {
    const app = await openFiche([aCompletedItem()]);
    app.writes.answer(writeAnswers.noContent());
    announced();

    await remove();

    expect(announced().at(-1)).toBe(REMOVED);
  });

  test('a supplement that a sync takes away is not said', async () => {
    const item = aCompletedItem();
    const app = await openFiche([item]);
    announced();

    await app.syncs({ items: [{ ...item, web_supplement: null }] });

    expect(fiche().queryByText(HEADING)).toBeNull();
    expect(announced()).toEqual([]);
  });

  test('a supplement removed stays away as long as the app runs, even if no sync succeeds', async () => {
    const other = aCompletedItem({ title: 'Installer Tyl' });
    const app = await openFiche([aCompletedItem(), other], {
      server: (server) => {
        server.answer(answers.page(lastPage({}, 'T2')));
        server.fallback = () => answers.noAnswer();
      },
    });
    app.writes.answer(writeAnswers.noContent());
    await remove();
    await goBack();

    await settle(11 * 60_000);

    await openFromList('Installer Orane');
    expect(fiche().getByRole('header', { name: 'Installer Orane' })).toBeVisible();
    expect(fiche().queryByText(HEADING)).toBeNull();
    // It is the one of this item alone.
    await goBack();
    await openFromList('Installer Tyl');
    expect(fiche().getByText(HEADING)).toBeVisible();
  });

  test('while its answer is awaited, it says so beside « Retirer » and sends nothing else', async () => {
    const app = await openFiche(linked(aCompletedItem()));
    const held = app.writes.hold();
    app.writes.answer(held.answer);

    await remove();

    const lines = linesShown();
    const from = lines.indexOf('Retirer');
    expect(lines.slice(from, from + 2)).toEqual(['Retirer', 'Envoi au serveur…']);
    expect(removeButton()).toBeDisabled();
    expect(fiche().getByRole('button', { name: /^Retirer le lien/ })).toBeDisabled();
    held.release(writeAnswers.noContent());
    await settle();
    expect(fiche().queryByText('Envoi au serveur…')).toBeNull();
    expect(fiche().getByRole('button', { name: /^Retirer le lien/ })).toBeEnabled();
  });

  test('Annuler keeps the supplement', async () => {
    const app = await openFiche([aCompletedItem()]);

    await remove('Annuler');

    expect(app.writes.requests).toEqual([]);
    expect(fiche().getByText(LICENCE)).toBeVisible();
  });

  test('A supplement already gone leaves without a message', async () => {
    const app = await openFiche([aCompletedItem()]);
    app.writes.answer(writeAnswers.problem(404));
    app.server.answer(answers.never());
    const syncs = syncsOf(app);

    await remove();

    expect(fiche().queryByText(HEADING)).toBeNull();
    // The confirmation alone.
    expect(alertsShown()).toHaveLength(1);
    expect(syncsOf(app)).toBe(syncs + 1);
  });

  test('A removal of the supplement without answer is said', async () => {
    const app = await openFiche([aCompletedItem()]);
    app.writes.answer(writeAnswers.noAnswer());

    await remove();

    expect(alertTitles().at(-1)).toBe(NO_ANSWER);
    expect(fiche().getByText(LICENCE)).toBeVisible();
    expect(removeButton()).toBeEnabled();
  });

  test('a removal whose answer was lost shows at the sync it asks', async () => {
    const item = aCompletedItem();
    const app = await openFiche([item]);
    app.writes.answer(writeAnswers.noAnswer());
    // The server had removed it.
    app.server.answer(answers.page(lastPage({ items: [{ ...item, web_supplement: null }] }, 'T3')));

    await remove();

    expect(alertTitles().at(-1)).toBe(NO_ANSWER);
    expect(fiche().queryByText(HEADING)).toBeNull();
  });

  test('two questions answered in a row send one removal', async () => {
    const app = await openFiche([aCompletedItem()]);
    app.writes.fallback = () => writeAnswers.noAnswer();
    const button = removeButton();
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(alertsShown()).toHaveLength(2);

    await act(async () => {
      for (const { buttons } of alertsShown()) {
        buttons.at(-1)?.onPress?.();
      }
    });
    await settle();

    expect(removals(app)).toHaveLength(1);
    expect(alertTitles().slice(2)).toEqual([NO_ANSWER]);
  });

  test('a removal is never kept for later, even if TanStack thinks the phone offline', async () => {
    const app = await openFiche([aCompletedItem()]);
    app.writes.answer(writeAnswers.noAnswer());
    onlineManager.setOnline(false);

    await remove();

    expect(removals(app)).toHaveLength(1);
    expect(alertTitles().at(-1)).toBe(NO_ANSWER);
    expect(fiche().queryByText('Envoi au serveur…')).toBeNull();
  });

  test('Offline the supplement cannot be removed', async () => {
    const app = await openFiche([aCompletedItem()], offline);
    app.writes.networkOff = false;

    expect(fiche().getByText(LICENCE)).toBeVisible();
    const button = removeButton();
    expect(button).toBeDisabled();
    expect(within(button).getByText(NEEDS_NETWORK)).toBeVisible();
    expect(button.props.accessibilityHint).toBe(NEEDS_NETWORK);
    await press(button);
    expect(alertsShown()).toEqual([]);
    expect(app.writes.requests).toEqual([]);
  });

  test('during another network action of the fiche, it is not removed', async () => {
    const app = await openFiche([aCompletedItem()]);
    app.writes.answer(writeAnswers.never());

    await chooseFromMenu('Réanalyser cette nuit');

    expect(removeButton()).toBeDisabled();
  });

  test('while a category is being deleted, it is not removed', async () => {
    const app = await openFiche([aCompletedItem()], {
      content: { categories: [aCategory(9, 'Ménage')] },
    });
    app.writes.answer(writeAnswers.never());
    // Back to the shelves, through the list.
    await goBack();
    await goBack();
    await chooseAction(shelfRow('Ménage'), 'Supprimer');
    await pressAlertButton('Supprimer');

    await openList({ kind: 'all' });
    await openFromList('Installer Orane');

    expect(removeButton()).toBeDisabled();
  });

  test('The supplement logs nothing', async () => {
    const printed = captureConsole();
    jest
      .mocked(Linking.openURL)
      .mockRejectedValue(new Error('Unable to open URL: https://orane.example/licence'));
    const app = await openFiche([aCompletedItem()], {
      writes: (writes) => {
        writes.fallback = () => writeAnswers.problem(500);
      },
    });

    await press(siteLinks()[0]!);
    await remove();

    expect(fiche().getByText(LINK_FAILED)).toBeVisible();
    expect(removals(app)).toHaveLength(1);
    expect(alertTitles().at(-1)).toBe('Hippo a refusé');
    const output = printed();
    for (const content of ['Installer Orane', LICENCE, 'orane.example']) {
      expect(output).not.toContain(content);
    }
  });
});
