// « Dans tes autres fiches » (RG-144, RG-145, related-items design D11): what another fiche brings,
// the way to it and back, its removal with the network. On the app's real routes, the copy on a real
// SQLite; the items and their sentences are invented.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { row as shelfRow } from '@/features/classification/__fixtures__/shelves';
import { focused } from '@/features/edition/__fixtures__/edition';
import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import {
  aCategory,
  lastPage,
  nextItemId,
  type Item,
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

const HEADING = 'Dans tes autres fiches';
const ONE = "Lien trouvé et phrase écrite par l'IA";
const SEVERAL = "Liens trouvés et phrases écrites par l'IA";
const ADDS = 'Donne la commande de sauvegarde.';
const NEEDS_NETWORK = 'Disponible avec le réseau';

type Related = Item['related'][number];

/** The fiche on top of the library's stack: the one below it stays mounted. */
const fiche = () => within(inTop('library').getByTestId('fiche-scroll'));
const link = (name: string | RegExp) => fiche().getByRole('button', { name });
const removeButton = (title: string) => link(`Retirer le lien avec ${title}`);
const linksShown = () => fiche().queryAllByRole('button', { name: /^(Complétée par|Complète) / });

const anItemRead = (title: string, overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), { title, read_status: 'read', read_progress: 1, ...overrides });

const relatedTo = (item: Item, relation: Related['relation'], adds = ADDS): Related => ({
  item_id: item.id,
  relation,
  adds,
});

/** « Installer Orane » and the newer « Orane sur un NAS », linked as the server answers them. */
function aLinkedPair(overrides: Partial<Item> = {}): { older: Item; newer: Item } {
  const older = anItemRead('Installer Orane', overrides);
  const newer = anItemRead('Orane sur un NAS');
  return {
    older: { ...older, related: [relatedTo(newer, 'completed_by')] },
    newer: { ...newer, related: [relatedTo(older, 'completes')] },
  };
}

/** An item completed by `count` others, « Orane 1 » first, then these others. */
function aMuchLinkedItem(count: number): Item[] {
  const others = Array.from({ length: count }, (_, i) => anItemRead(`Orane ${i + 1}`));
  const item = anItemRead('Installer Orane', {
    related: others.map((other, i) => relatedTo(other, 'completed_by', `Apport ${i + 1}.`)),
  });
  return [item, ...others];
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

/** Asks to remove the link with `title`, then answers the confirmation. */
async function remove(title: string, answer = 'Retirer'): Promise<void> {
  await press(removeButton(title));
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

/** Opens an item from its row in « Tous les éléments ». */
const openFromList = (title: string) =>
  press(inLibraryList().getByRole('button', { name: new RegExp(`^${title}, `) }));

const NO_ANSWER = 'Retrait impossible : serveur injoignable. Réessaie avec le réseau.';
const alertTitles = () => alertsShown().map(({ title }) => title);

afterEach(async () => {
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
  await tearDown();
});

describe('The fiche shows what the other fiches bring', () => {
  test('The older fiche shows what the newer one brings', async () => {
    const { older, newer } = aLinkedPair();
    await openFiche([older, newer]);

    expect(fiche().getByRole('header', { name: HEADING })).toBeVisible();
    expect(fiche().getByText(ONE)).toBeVisible();
    expect(fiche().getByText(ADDS)).toBeVisible();
    expect(fiche().getByText('Complétée par « Orane sur un NAS »')).toBeVisible();
    // Below the template and « Lu ✓ », above what the user wrote.
    expect(within(fiche().getByTestId('fiche-template')).queryByText(HEADING)).toBeNull();
    const lines = screenText(inTop('library').getByTestId('fiche-scroll')).split('\n');
    const places = [
      genericExample().key_points.at(-1),
      'Lu ✓',
      HEADING,
      '＋ Ajouter une annotation',
    ];
    expect(places.map((text) => lines.indexOf(text ?? ''))).toEqual(
      places.map((text) => lines.indexOf(text ?? '')).toSorted((a, b) => a - b),
    );
    expect(lines).toEqual(expect.arrayContaining(places));
  });

  test('The newer fiche shows the older one', async () => {
    const { older, newer } = aLinkedPair();
    await openFiche([newer, older]);

    expect(fiche().getByText(ADDS)).toBeVisible();
    expect(fiche().getByText('Complète « Installer Orane »')).toBeVisible();
  });

  test('More than three links are folded', async () => {
    await openFiche(aMuchLinkedItem(5));
    focused();

    expect(fiche().getByText(SEVERAL)).toBeVisible();
    expect(linksShown()).toHaveLength(3);
    await press(link('Voir les 2 autres'));

    expect(linksShown()).toHaveLength(5);
    expect(fiche().queryByRole('button', { name: /^Voir / })).toBeNull();
    // The button left under the finger: VoiceOver goes to the first link it brought.
    expect(focused()).toEqual(['Complétée par Orane 4. Apport 4.']);
  });

  test('a fourth link alone is folded in the singular', async () => {
    await openFiche(aMuchLinkedItem(4));

    await press(link("Voir l'autre lien"));

    expect(linksShown()).toHaveLength(4);
  });

  test('An item without link shows no block', async () => {
    await openFiche([anItemRead('Installer Orane')]);

    expect(fiche().getByText('Lu ✓')).toBeVisible();
    expect(fiche().queryByText(HEADING)).toBeNull();
  });

  test('An item of an older server or copy shows no block', async () => {
    const { related: _, ...older } = anItemRead('Installer Orane');
    await openFiche([older as Item]);

    expect(fiche().getByTestId('fiche-template')).toBeVisible();
    expect(link("Ouvrir l'original")).toBeVisible();
    expect(fiche().queryByText(HEADING)).toBeNull();
  });

  test('A link to an item that is not in the copy is not shown', async () => {
    const { older, newer } = aLinkedPair();
    const missing: Related = { item_id: nextItemId(), relation: 'completed_by', adds: 'Autre.' };
    await openFiche([{ ...older, related: [missing, ...older.related] }, newer]);

    expect(linksShown()).toHaveLength(1);
    expect(fiche().queryByText('Autre.')).toBeNull();
    expect(fiche().getByText(ONE)).toBeVisible();
    expect(fiche().queryByRole('button', { name: /^Voir / })).toBeNull();
  });

  test('A link follows the title of its fiche', async () => {
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer]);

    await app.syncs({ items: [{ ...newer, title: 'Orane 3 sur un NAS' }] });

    expect(fiche().getByText('Complétée par « Orane 3 sur un NAS »')).toBeVisible();
    expect(fiche().queryByText('Complétée par « Orane sur un NAS »')).toBeNull();
  });

  test('nothing is cut, however long, and every control is large enough', async () => {
    const title = 'Orane '.repeat(20).trim();
    const adds = `${'Donne une option de plus '.repeat(8).trim()}.`;
    const newer = anItemRead(title);
    const item = anItemRead('Installer Orane', {
      related: [relatedTo(newer, 'completed_by', adds)],
    });
    await openFiche([item, newer]);

    for (const text of [HEADING, ONE, adds, `Complétée par « ${title} »`, 'Retirer']) {
      expect(fiche().getByText(text).props.numberOfLines).toBeUndefined();
    }
    for (const control of [linksShown()[0], removeButton(title)]) {
      const { minHeight } = StyleSheet.flatten(control?.props.style);
      expect(Number(minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
    }
  });
});

describe('A link opens the other fiche', () => {
  test('A link opens its fiche offline', async () => {
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer], offline);

    await press(link(/^Complétée par Orane sur un NAS/));

    expect(app.pathname()).toBe(`/item/${newer.id}`);
    expect(fiche().getByRole('header', { name: 'Orane sur un NAS' })).toBeVisible();
    expect(fiche().getByText('Complète « Installer Orane »')).toBeVisible();
  });

  test('going back shows the first fiche where it was left', async () => {
    const { older, newer } = aLinkedPair({ read_status: 'in_progress', read_progress: 0.1 });
    const app = await openFiche([older, newer]);
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(1_100);
    scrollCommands();

    // Two presses in a row open it once.
    const button = link(/^Complétée par Orane sur un NAS/);
    await fireEvent.press(button);
    await fireEvent.press(button);
    await settle(50);
    expect(app.pathname()).toBe(`/item/${newer.id}`);
    await goBack();

    expect(app.pathname()).toBe(`/item/${older.id}`);
    expect(ficheProgress()).toBe(50);
    expect(scrollCommands()).toEqual([]);
    expect(fiche().queryByRole('button', { name: /^Reprendre/ })).toBeNull();
  });

  test('A link is read as one button', async () => {
    const { older, newer } = aLinkedPair();
    await openFiche([older, newer]);

    expect(link(`Complétée par Orane sur un NAS. ${ADDS}`)).toBeVisible();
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

  test('The other fiches have their line', async () => {
    const { older, newer } = aLinkedPair({ fiche: threeSections, annotations: 'À relire.' });
    await openFiche([older, newer]);
    await layOutFiche({ templateBottom: 3_000, templateTop: 300 });
    await layOutSections({ related: 3_200, annotations: 3_600 }, { contentHeight: 6_000 });
    await press(screen.getByRole('button', { name: /^Sommaire, / }));
    expect(titles().slice(-2)).toEqual([HEADING, 'Mes annotations']);
    scrollCommands();
    focused();

    await press(contentsRows().at(-2)!);
    await settle(1_000);

    expect(scrollCommands()).toEqual([expect.objectContaining({ y: 3_200 - 11 })]);
    expect(focused()).toEqual([HEADING]);
  });

  test('a link just removed leaves the table of contents too', async () => {
    const { older, newer } = aLinkedPair({ fiche: threeSections });
    await openFiche([older, newer], {
      writes: (writes) => {
        writes.fallback = () => writeAnswers.noContent();
      },
    });
    await remove('Orane sur un NAS');

    await press(screen.getByRole('button', { name: /^Sommaire, / }));

    expect(titles().at(-1)).toMatch(/^Trois, /);
  });
});

describe('The links move nothing in the fiche', () => {
  test('A link that comes while reading moves nothing', async () => {
    const { older, newer } = aLinkedPair({ read_status: 'in_progress', read_progress: 0.1 });
    const app = await openFiche([{ ...older, related: [] }, newer], {
      writes: (writes) => {
        writes.fallback = () => writeAnswers.ok(older);
      },
    });
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(1_100);
    await settle(5_000);
    const recorded = app.writes.requests.map((request) => request.body);
    expect(recorded).toEqual([{ read_progress: 0.5 }]);
    scrollCommands();
    expect(fiche().queryByText(HEADING)).toBeNull();

    await app.syncs({ items: [{ ...older, read_progress: 0.5 }] });

    expect(fiche().getByText(HEADING)).toBeVisible();
    expect(within(fiche().getByTestId('fiche-template')).queryByText(HEADING)).toBeNull();
    expect(ficheProgress()).toBe(50);
    expect(scrollCommands()).toEqual([]);
    expect(fiche().queryByText('Lu ✓')).toBeNull();
    await settle(5_000);
    expect(app.writes.requests.map((request) => request.body)).toEqual(recorded);
  });
});

describe('A link is removed from the fiche, with the network', () => {
  test('A confirmed removal takes the link away', async () => {
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer]);
    app.writes.answer(writeAnswers.noContent());
    // The sync after it never ends: the copy still holds the link.
    app.server.answer(answers.never());
    const syncs = syncsOf(app);

    await press(removeButton('Orane sur un NAS'));
    const [alert] = alertsShown();
    expect(alert).toEqual(
      expect.objectContaining({
        title: 'Retirer ce lien ?',
        message:
          'Les deux fiches restent. Hippo ne les reliera plus, même après une nouvelle analyse.',
      }),
    );
    expect(alert?.buttons.map((button) => [button.text, button.style])).toEqual([
      ['Annuler', 'cancel'],
      ['Retirer', 'destructive'],
    ]);
    expect(removals(app)).toEqual([]);
    await pressAlertButton('Retirer');
    await settle();

    expect(removals(app)).toEqual([`/api/items/${older.id}/related/${newer.id}`]);
    expect(fiche().queryByText(HEADING)).toBeNull();
    expect(syncsOf(app)).toBe(syncs + 1);
    // Gone from both sides, and still gone once the fiche is opened again.
    await goBack();
    for (const title of ['Orane sur un NAS', 'Installer Orane']) {
      await press(inLibraryList().getByRole('button', { name: new RegExp(`^${title}`) }));
      expect(fiche().getByRole('header', { name: title })).toBeVisible();
      expect(fiche().queryByText(HEADING)).toBeNull();
      await goBack();
    }
  });

  test('a link removed among others gives its place to the next', async () => {
    const app = await openFiche(aMuchLinkedItem(5));
    app.writes.answer(writeAnswers.noContent());
    app.server.answer(answers.never());
    focused();

    await remove('Orane 2');

    expect(linksShown().map((button) => button.props.accessibilityLabel)).toEqual([
      'Complétée par Orane 1. Apport 1.',
      'Complétée par Orane 3. Apport 3.',
      'Complétée par Orane 4. Apport 4.',
    ]);
    expect(link("Voir l'autre lien")).toBeVisible();
    expect(focused()).toEqual(['Complétée par Orane 3. Apport 3.']);
  });

  test('VoiceOver goes to the heading once the last of several links is removed', async () => {
    const app = await openFiche(aMuchLinkedItem(2));
    app.writes.answer(writeAnswers.noContent());
    focused();
    announced();

    await remove('Orane 2');

    expect(linksShown()).toHaveLength(1);
    expect(focused()).toEqual([HEADING]);
    expect(announced()).not.toContain('Lien retiré');
  });

  test('the only link removed is said to VoiceOver, which has nowhere to go', async () => {
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer]);
    app.writes.answer(writeAnswers.noContent());
    focused();
    announced();

    await remove('Orane sur un NAS');

    expect(fiche().queryByText(HEADING)).toBeNull();
    expect(focused()).toEqual([]);
    expect(announced().at(-1)).toBe('Lien retiré');
  });

  test('a link that a sync takes away is not said', async () => {
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer]);
    announced();

    await app.syncs({ items: [{ ...older, related: [] }] });

    expect(fiche().queryByText(HEADING)).toBeNull();
    expect(announced()).toEqual([]);
  });

  test('however many the links, the one that takes the place of another has the focus', async () => {
    const app = await openFiche(aMuchLinkedItem(25));
    app.writes.answer(writeAnswers.noContent());
    await press(link('Voir les 22 autres'));
    focused();

    await remove('Orane 22');

    expect(linksShown()).toHaveLength(24);
    expect(focused()).toEqual(['Complétée par Orane 23. Apport 23.']);
  });

  test('a link removed stays away as long as the app runs, even if no sync succeeds', async () => {
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer], {
      server: (server) => {
        server.answer(answers.page(lastPage({}, 'T2')));
        server.fallback = () => answers.noAnswer();
      },
    });
    app.writes.answer(writeAnswers.noContent());
    await remove('Orane sur un NAS');
    await goBack();

    await settle(11 * 60_000);

    await openFromList('Installer Orane');
    expect(fiche().getByRole('header', { name: 'Installer Orane' })).toBeVisible();
    expect(fiche().queryByText(HEADING)).toBeNull();
  });

  test('while its answer is awaited, it says so and no other link is removed', async () => {
    const app = await openFiche(aMuchLinkedItem(2));
    const held = app.writes.hold();
    app.writes.answer(held.answer);

    await remove('Orane 1');

    // Beside the link it is about, however long the list below it.
    const lines = screenText(inTop('library').getByTestId('fiche-scroll')).split('\n');
    const from = lines.indexOf('Apport 1.');
    expect(lines.slice(from + 2, from + 5)).toEqual(['Retirer', 'Envoi au serveur…', 'Apport 2.']);
    expect(removeButton('Orane 2')).toBeDisabled();
    expect(linksShown()).toHaveLength(2);
    held.release(writeAnswers.noContent());
    await settle();
    expect(fiche().queryByText('Envoi au serveur…')).toBeNull();
    expect(removeButton('Orane 2')).toBeEnabled();
  });

  test('Annuler keeps the link', async () => {
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer]);

    await remove('Orane sur un NAS', 'Annuler');

    expect(app.writes.requests).toEqual([]);
    expect(linksShown()).toHaveLength(1);
  });

  test('A link already gone leaves without a message', async () => {
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer]);
    app.writes.answer(writeAnswers.problem(404));
    app.server.answer(answers.never());
    const syncs = syncsOf(app);

    await remove('Orane sur un NAS');

    expect(fiche().queryByText(HEADING)).toBeNull();
    // The confirmation alone.
    expect(alertsShown()).toHaveLength(1);
    expect(syncsOf(app)).toBe(syncs + 1);
  });

  test('A removal without answer is said', async () => {
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer]);
    app.writes.answer(writeAnswers.noAnswer());

    await remove('Orane sur un NAS');

    expect(alertTitles().at(-1)).toBe(NO_ANSWER);
    expect(linksShown()).toHaveLength(1);
    expect(removeButton('Orane sur un NAS')).toBeEnabled();
  });

  test('a removal whose answer was lost shows at the sync it asks', async () => {
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer]);
    app.writes.answer(writeAnswers.noAnswer());
    // The server had removed it: its items come without the link.
    const unlinked = [older, newer].map((item) => ({ ...item, related: [] }));
    app.server.answer(answers.page(lastPage({ items: unlinked }, 'T3')));

    await remove('Orane sur un NAS');

    expect(alertTitles().at(-1)).toBe(NO_ANSWER);
    expect(fiche().queryByText(HEADING)).toBeNull();
  });

  test('two questions answered in a row send one removal', async () => {
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer]);
    app.writes.fallback = () => writeAnswers.noAnswer();
    const button = removeButton('Orane sur un NAS');
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(alertTitles()).toEqual(['Retirer ce lien ?', 'Retirer ce lien ?']);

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
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer]);
    app.writes.answer(writeAnswers.noAnswer());
    onlineManager.setOnline(false);

    await remove('Orane sur un NAS');

    expect(removals(app)).toHaveLength(1);
    expect(alertTitles().at(-1)).toBe(NO_ANSWER);
    expect(fiche().queryByText('Envoi au serveur…')).toBeNull();
  });

  test('Offline a link cannot be removed', async () => {
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer], offline);
    app.writes.networkOff = false;

    expect(linksShown()).toHaveLength(1);
    const button = removeButton('Orane sur un NAS');
    expect(button).toBeDisabled();
    expect(within(button).getByText(NEEDS_NETWORK)).toBeVisible();
    expect(button.props.accessibilityHint).toBe(NEEDS_NETWORK);
    await press(button);
    expect(alertsShown()).toEqual([]);
    expect(app.writes.requests).toEqual([]);
  });

  test('during another network action of the fiche, no link is removed', async () => {
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer]);
    app.writes.answer(writeAnswers.never());

    await chooseFromMenu('Réanalyser cette nuit');

    expect(removeButton('Orane sur un NAS')).toBeDisabled();
  });

  test('while a category is being deleted, no link is removed', async () => {
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer], {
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

    expect(removeButton('Orane sur un NAS')).toBeDisabled();
  });

  test('The links log nothing', async () => {
    const printed = captureConsole();
    const { older, newer } = aLinkedPair();
    const app = await openFiche([older, newer], {
      writes: (writes) => {
        writes.fallback = () => writeAnswers.problem(500);
      },
    });

    await press(link(/^Complétée par Orane sur un NAS/));
    await goBack();
    await remove('Orane sur un NAS');

    expect(removals(app)).toHaveLength(1);
    expect(alertsShown().at(-1)?.title).toBe('Hippo a refusé');
    const output = printed();
    for (const content of ['Installer Orane', 'Orane sur un NAS', ADDS]) {
      expect(output).not.toContain(content);
    }
  });
});
