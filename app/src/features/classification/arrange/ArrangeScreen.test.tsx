// « Organiser » (category-arrangement), on the app's real routes.
import { act, screen } from 'expo-router/testing-library';
import { impactAsync } from 'expo-haptics';
import { AccessibilityInfo, Animated } from 'react-native';

import { setFontScale, setPhone, SHOWN } from '@/features/library/__fixtures__/entries';
import {
  aCategory,
  anItem,
  lastPage,
  type Category,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureConsole } from '@/testing/captureConsole';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  belowEveryRow,
  dragRow,
  endOfArrange,
  holdFinger,
  interruptFinger,
  layOutArrange,
  liftFinger,
  moveFinger,
  putFinger,
  scrollArrange,
  topOnScreen,
} from '@/testing/finger';
import {
  actionsOf,
  alertsShown,
  allTexts,
  chooseAction,
  goBack,
  inLibraryList,
  press,
  pressAlertButton,
  pressTab,
  renderApp,
  settle,
  styleOf,
  textOf,
  within,
  type App,
} from '@/testing/renderApp';
import { layersOf, levelOf, raisedIn } from '@/testing/relief';
import tokens from '@/ui/theme/tokens.json';

import { sent } from '../__fixtures__/shelves';

jest.mock('expo-haptics', () => ({
  ...jest.requireActual<typeof import('expo-haptics')>('expo-haptics'),
  impactAsync: jest.fn(async () => undefined),
}));

let said: string[] = [];

beforeEach(() => {
  said = [];
  jest.mocked(impactAsync).mockClear();
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation((text) => void said.push(text));
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

type Content = NonNullable<Parameters<typeof renderApp>[0]>['content'];

const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** A category of the shelves. */
const shelf = (name: string) =>
  inLibraryList().getByRole('button', { name: new RegExp(`^${name}, `) });
const shelved = () =>
  inLibraryList()
    .getAllByTestId('category')
    .map((shown) => String(shown.props.accessibilityLabel).split(', ')[0]);

/** Opens « Organiser » from the shelves, some categories unfolded there. */
async function showArrange(content: Content, ...unfolded: string[]): Promise<App> {
  const app = await renderApp({ content });
  await pressTab('library');
  for (const name of unfolded) {
    await press(shelf(name));
  }
  await press(button('Organiser'));
  await settle();
  await layOutArrange();
  return app;
}

const arrange = () => within(screen.getByTestId('arrange-area', { includeHiddenElements: true }));
/** What VoiceOver reads of each row, in order. */
const labels = () =>
  arrange()
    .getAllByTestId('arrange-category')
    .map((row) => String(row.props.accessibilityLabel));
/** Each row, with what is above it: « Dev, dans Tech ». */
const shown = () => labels().map((label) => label.replace(/(, proposée)?, \d+ éléments?, .*$/, ''));
const row = (name: string) => {
  const found = arrange()
    .getAllByTestId('arrange-category')
    .find((shownRow) => String(shownRow.props.accessibilityLabel).startsWith(`${name}, `));
  if (found === undefined) {
    throw new Error(`No row ${name}, only ${shown().join(' ; ')}`);
  }
  return found;
};
const isUnfolded = (name: string) => row(name).props.accessibilityState?.expanded;
const alerts = () => alertsShown().map(({ title }) => title);
const isShown = (app: App) => app.pathname() === '/arrange';

const ACTUS = aCategory(6, 'Actus');
const CUISINE = aCategory(2, 'Cuisine');
const MAISON = aCategory(4, 'Maison');
const MENAGE = aCategory(7, 'Ménage', { parent_id: 4 });
const PLANTES = aCategory(5, 'Plantes');
const TECH = aCategory(9, 'Tech');
const DEV = aCategory(1, 'Dev', { parent_id: 9 });
const IA = aCategory(3, 'IA', { parent_id: 9 });
const JAVA = aCategory(8, 'Java & Spring', { parent_id: 1 });

const CHANGED = 'Tes catégories ont changé';
/** Said when the copy made a move impossible. */
const TAKEN_OUT = {
  title: CHANGED,
  message:
    "Ce qui n'est plus possible a été retiré. Vérifie ton rangement, puis touche « Terminé ».",
};

describe('Organiser opens the whole tree for rearranging', () => {
  test('Organiser opens on the tree as the shelves show it', async () => {
    const kubernetes = aCategory(10, 'Kubernetes', { parent_id: 9, status: 'proposed' });
    const app = await showArrange(
      {
        categories: [TECH, DEV, JAVA, CUISINE, kubernetes],
        items: [anItem({ category_id: 8 }), anItem({ category_id: 8 }), anItem({ category_id: 2 })],
      },
      'Tech',
    );
    const texts = () =>
      arrange()
        .getAllByTestId('arrange-row')
        .map((shownRow) => allTexts(shownRow).map(textOf).join(' '));

    expect(isShown(app)).toBe(true);
    expect(
      arrange().getByText(
        'Glisse une catégorie entre deux autres, ou sur une autre pour la mettre dedans.',
      ),
    ).toBeVisible();
    expect(texts()).toEqual(['Cuisine 1', 'Tech 2', 'Dev 2', 'Kubernetes 0 Proposée']);
    await press(row('Dev'));
    expect(texts()).toEqual([
      'Cuisine 1',
      'Tech 2',
      'Dev 2',
      'Java & Spring 2',
      'Kubernetes 0 Proposée',
    ]);
    expect(labels()[4]).toBe('Kubernetes, dans Tech, proposée, 0 élément, 2 sur 2');

    // A full screen above the tabs, not one of their screens.
    const [modal] =
      screen.root?.queryAll((node) => node.props.stackPresentation === 'fullScreenModal') ?? [];
    expect(within(modal!).getByTestId('arrange-area')).toBeVisible();
    const bars = /^RNS(TabsHostIOS|SearchBar)$/;
    expect(modal?.queryAll((node) => bars.test(node.type))).toEqual([]);
    expect(within(modal!).queryByText('Nouvelle catégorie')).toBeNull();
  });

  test('an item in several categories counts once in each and above them', async () => {
    await showArrange(
      {
        categories: [TECH, DEV, IA, CUISINE],
        items: [
          anItem({ category_id: 3, secondary_category_ids: [1, 2] }),
          anItem({ category_id: 1 }),
        ],
      },
      'Tech',
    );
    const counted = () => labels().map((label) => label.replace(/, \d+ sur \d+$/, ''));
    expect(counted()).toEqual([
      'Cuisine, 1 élément',
      'Tech, 2 éléments',
      'Dev, dans Tech, 2 éléments',
      'IA, dans Tech, 1 élément',
    ]);

    // Dev taken out of Tech: the item of both is still counted once in each.
    await chooseAction(row('Dev'), 'Déplacer vers…');
    await press(
      within(screen.getByTestId('places')).getByRole('button', {
        name: 'Tout en haut, sans parent',
      }),
    );

    expect(counted()).toEqual([
      'Cuisine, 1 élément',
      'Dev, 2 éléments',
      'Tech, 1 élément',
      'IA, dans Tech, 1 élément',
    ]);
  });

  test('A lone category is not arranged', async () => {
    await renderApp({ content: { categories: [CUISINE] } });
    await pressTab('library');

    expect(shelf('Cuisine')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Organiser' })).toBeNull();
  });

  test('A row keeps its name and its handle at the largest text size', async () => {
    const name = 'Conteneurs & orchestration';
    await showArrange(
      { categories: [TECH, DEV, aCategory(11, name, { parent_id: 1 })] },
      'Tech',
      'Dev',
    );

    for (const scale of [1, 3.571]) {
      await setFontScale(scale);
      const text = arrange().getByText(name);
      expect(text.props.numberOfLines).toBeUndefined();
      expect(text.props.allowFontScaling).toBeUndefined();
      const [handle] = arrange().getAllByTestId('arrange-handle', { includeHiddenElements: true });
      const style = styleOf(handle!);
      expect(Number(style.minWidth)).toBeGreaterThanOrEqual(tokens.sizes.target);
      expect(Number(style.minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
    }
  });

  test('a link to it opens the categories it names, and no other', async () => {
    await renderApp({
      content: { categories: [TECH, DEV, JAVA] },
      initialUrl: '/arrange?unfolded=9,abc,40',
    });

    expect(shown()).toEqual(['Tech', 'Dev, dans Tech']);
  });

  test('what is folded there does not change the shelves', async () => {
    await showArrange({ categories: [TECH, DEV, CUISINE] }, 'Tech');

    await press(row('Tech'));
    expect(shown()).toEqual(['Cuisine', 'Tech']);
    await press(button('Annuler'));

    expect(shelved()).toEqual(['Cuisine', 'Tech', 'Dev']);
  });
});

describe('A category is dragged by its handle', () => {
  test('A category is dropped between two others', async () => {
    await showArrange({ categories: [CUISINE, PLANTES, TECH] });

    await dragRow('Tech', { on: 'Cuisine', part: 0.1 });

    expect(shown()).toEqual(['Tech', 'Cuisine', 'Plantes']);
    expect(said).toEqual(['Ordre changé, 1 sur 3']);
  });

  test('A category is dropped between two others of another level', async () => {
    await showArrange(
      {
        categories: [TECH, DEV, IA, PLANTES],
        items: [anItem({ category_id: 5 }), anItem({ category_id: 1 })],
      },
      'Tech',
    );
    const start = (name: string) => styleOf(row(name)).paddingLeft;

    await dragRow('Plantes', { on: 'Dev', part: 0.9 });

    expect(labels()).toEqual([
      'Tech, 2 éléments, 1 sur 1',
      'Dev, dans Tech, 1 élément, 1 sur 3',
      'Plantes, dans Tech, 1 élément, 2 sur 3',
      'IA, dans Tech, 0 élément, 3 sur 3',
    ]);
    expect(start('Plantes')).toBe(start('Dev'));
    expect(said).toEqual(['Plantes est dans Tech']);
  });

  test('A category dropped just under an unfolded one goes first inside it', async () => {
    await showArrange({ categories: [TECH, DEV, IA, PLANTES] }, 'Tech');

    await dragRow('Plantes', { on: 'Tech', part: 0.9 });

    expect(shown()).toEqual(['Tech', 'Plantes, dans Tech', 'Dev, dans Tech', 'IA, dans Tech']);
  });

  test('A category is dropped onto another', async () => {
    await showArrange({
      categories: [
        MAISON,
        aCategory(10, 'Bricolage', { parent_id: 4 }),
        MENAGE,
        TECH,
        { ...IA, position: 1 },
        { ...DEV, position: 2 },
        CUISINE,
        ACTUS,
      ],
    });

    await dragRow('Cuisine', { on: 'Maison' });
    await dragRow('Actus', { on: 'Tech' });

    expect([isUnfolded('Maison'), isUnfolded('Tech')]).toEqual([true, true]);
    expect(shown()).toEqual([
      'Maison',
      'Bricolage, dans Maison',
      'Cuisine, dans Maison',
      'Ménage, dans Maison',
      'Tech',
      'IA, dans Tech',
      'Dev, dans Tech',
      'Actus, dans Tech',
    ]);
    expect(said).toEqual(['Cuisine est dans Maison', 'Actus est dans Tech']);
  });

  test('A category is dropped below every row', async () => {
    await showArrange({ categories: [CUISINE, TECH, DEV] }, 'Tech');

    await dragRow('Cuisine', belowEveryRow());
    await dragRow('Dev', belowEveryRow());

    expect(shown()).toEqual(['Tech', 'Cuisine', 'Dev']);
    expect(said).toEqual(['Ordre changé, 2 sur 2', 'Dev est tout en haut']);
  });

  test('A category dropped on itself or below itself stays', async () => {
    await showArrange({ categories: [CUISINE, TECH, DEV] }, 'Tech');
    const before = labels();

    await dragRow('Tech', { on: 'Tech' });
    await dragRow('Tech', { on: 'Dev' });
    expect(await putFinger('Tech')).toBe(true);
    await moveFinger({ on: 'Cuisine' });
    await interruptFinger();

    expect(labels()).toEqual(before);
    expect(said).toEqual([]);
    await press(button('Terminé'));
    expect(screen.queryByTestId('arrange-area')).toBeNull();
  });

  test('A touch beside the handle does not drag', async () => {
    await showArrange({ categories: [CUISINE, TECH] });

    expect(await putFinger('Tech', 'name')).toBe(false);

    expect(screen.queryByTestId('arrange-copy')).toBeNull();
    expect(shown()).toEqual(['Cuisine', 'Tech']);
  });

  test('A folded category unfolds under a pause', async () => {
    await showArrange({ categories: [MAISON, MENAGE, CUISINE] });

    expect(await putFinger('Cuisine')).toBe(true);
    await moveFinger({ on: 'Maison' }, 600);
    expect(isUnfolded('Maison')).toBe(false);
    await holdFinger(100);
    expect(isUnfolded('Maison')).toBe(true);
    await moveFinger({ on: 'Ménage', part: 0.9 });
    await liftFinger();

    expect(shown()).toEqual(['Maison', 'Ménage, dans Maison', 'Cuisine, dans Maison']);
  });

  test('the pause starts again once the finger left the category', async () => {
    await showArrange({ categories: [MAISON, MENAGE, CUISINE] });

    await putFinger('Cuisine');
    await moveFinger({ on: 'Maison' }, 600);
    await moveFinger({ on: 'Maison', part: 0.1 });
    await moveFinger({ on: 'Maison' }, 600);

    expect(isUnfolded('Maison')).toBe(false);
  });

  test('The list scrolls near its edges', async () => {
    const categories = Array.from({ length: 30 }, (_, index) =>
      aCategory(index + 1, `Rayon ${String(index + 1).padStart(2, '0')}`),
    );
    await showArrange({ categories });
    const end = endOfArrange();

    expect(await putFinger('Rayon 01')).toBe(true);
    await moveFinger({ y: 400 });
    expect(await holdFinger(200)).toEqual([]);
    await moveFinger({ y: 792 }, 0);
    const offsets = [...(await holdFinger(300)), ...(await holdFinger(5_000))];
    expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
    expect(offsets.length).toBeGreaterThan(30);
    expect(offsets.at(-1)).toBe(end);
    // At its end, it is asked nothing more.
    expect(await holdFinger(500)).toEqual([]);
    await liftFinger();

    expect(shown().at(-1)).toBe('Rayon 01');
    expect(shown()).toHaveLength(30);
  });

  test('A name taken at the place is refused at the drop', async () => {
    await showArrange(
      {
        categories: [
          aCategory(1, 'Dev'),
          aCategory(10, 'Outils', { parent_id: 1 }),
          MAISON,
          aCategory(11, 'outils', { parent_id: 4 }),
        ],
      },
      'Dev',
    );

    await dragRow('Outils', { on: 'Maison' });

    expect(alerts()).toEqual([
      '« Outils » existe déjà sous Maison. Pour réunir les deux, fusionne-les.',
    ]);
    expect(shown()).toEqual(['Dev', 'Outils, dans Dev', 'Maison']);
  });

  test('rows of any height are aimed at where they are', async () => {
    await showArrange({ categories: [CUISINE, MAISON, PLANTES, TECH] });
    await layOutArrange({ Cuisine: 130, Plantes: 90 });

    // On Maison, where a row of one line would have put Tech.
    await dragRow('Tech', { on: 'Maison' });

    expect(shown()).toEqual(['Cuisine', 'Maison', 'Tech, dans Maison', 'Plantes']);
  });

  test('a second finger neither grabs nor leads', async () => {
    await showArrange({ categories: [CUISINE, MAISON, TECH] });

    // One on the list already: both would scroll and drag.
    expect(await putFinger('Cuisine', 'name')).toBe(false);
    expect(await putFinger('Tech', 'handle', 2)).toBe(false);
    await liftFinger(2);
    await liftFinger();

    expect(await putFinger('Tech')).toBe(true);
    await moveFinger({ on: 'Cuisine', part: 0.1 });
    await putFinger('Maison', 'name', 2);
    await moveFinger({ on: 'Maison' }, 50, 2);
    expect(screen.getByTestId('arrange-line', { includeHiddenElements: true })).toBeTruthy();
    await liftFinger(2);
    expect(shown()).toEqual(['Cuisine', 'Maison', 'Tech']);
    await liftFinger();

    expect(shown()).toEqual(['Tech', 'Cuisine', 'Maison']);
  });

  test('lifting the finger that drags drops, with another one still on the list', async () => {
    await showArrange({ categories: [CUISINE, MAISON, TECH] });

    expect(await putFinger('Tech')).toBe(true);
    await putFinger('Maison', 'name', 2);
    await moveFinger({ on: 'Cuisine', part: 0.1 });
    await liftFinger();

    expect(shown()).toEqual(['Tech', 'Cuisine', 'Maison']);
    expect(screen.queryByTestId('arrange-copy', { includeHiddenElements: true })).toBeNull();
    await moveFinger({ on: 'Cuisine' }, 50, 2);
    await liftFinger(2);
    expect(shown()).toEqual(['Tech', 'Cuisine', 'Maison']);
    expect(said).toEqual(['Ordre changé, 1 sur 3']);
  });

  test('the view around the list keeps the touch, and its place in the native tree', async () => {
    await showArrange({ categories: [CUISINE, TECH] });
    const { props } = screen.getByTestId('arrange-area');

    expect(props.collapsable).toBe(false);
    expect(props.onResponderTerminationRequest()).toBe(false);
  });

  test('nothing runs any more once the row is dropped, or the screen left', async () => {
    const app = await showArrange({ categories: [CUISINE, TECH] });
    const frames = jest.spyOn(globalThis, 'requestAnimationFrame');
    const asked = async () => {
      await settle();
      frames.mockClear();
      await settle(200);
      return frames.mock.calls.length;
    };

    await putFinger('Tech');
    expect(await asked()).toBeGreaterThan(5);
    await liftFinger();
    expect(await asked()).toBe(0);

    await putFinger('Tech');
    await goBack();
    expect(app.pathname()).toBe('/library');
    expect(await asked()).toBe(0);
  });

  test('the copy of the row ends above the name it is dropped on', async () => {
    await showArrange({ categories: [CUISINE, MAISON, TECH] });
    await layOutArrange({ Cuisine: 130 });
    // A native value: what is drawn of it is not seen in jest.
    const set = jest.spyOn(Animated.Value.prototype, 'setValue');
    const bottom = () => set.mock.lastCall?.[0];

    await putFinger('Tech');
    for (const part of [0.95, 0.5, 0.05]) {
      await moveFinger({ on: 'Cuisine', part });
      expect(bottom()).toBeLessThanOrEqual(topOnScreen('Cuisine'));
      // Nor out of reach of the finger: by the height of the row at most.
      expect(bottom()).toBeGreaterThanOrEqual(topOnScreen('Cuisine') - 130);
    }
  });

  test('a list still moving is not grabbed: the touch stops it', async () => {
    await showArrange({ categories: [CUISINE, TECH] });

    await scrollArrange(-90);
    expect(await putFinger('Tech')).toBe(false);
    await settle(99);
    expect(await putFinger('Tech')).toBe(false);
    await settle(1);
    expect(await putFinger('Tech')).toBe(true);
  });

  test('a copy of the row follows the finger, and the place is marked', async () => {
    await showArrange({ categories: [CUISINE, MAISON, TECH, DEV] }, 'Tech');
    const hidden = { includeHiddenElements: true };
    const opacity = (index: number) =>
      styleOf(arrange().getAllByTestId('arrange-category')[index]!.parent!).opacity ?? 1;

    expect(await putFinger('Tech')).toBe(true);
    await moveFinger({ on: 'Cuisine' });

    const copy = screen.getByTestId('arrange-copy', hidden);
    expect(allTexts(copy).map(textOf)).toEqual(['Tech']);
    expect([0, 1, 2, 3].map(opacity)).toEqual([1, 1, 0.3, 0.3]);
    expect(screen.getByTestId('arrange-frame', hidden)).toBeTruthy();
    expect(screen.queryByTestId('arrange-line', hidden)).toBeNull();
    // A second finger on the bar would leave what is being dragged.
    expect([button('Annuler'), button('Terminé')].map((b) => b.props.accessibilityState)).toEqual([
      { disabled: true },
      { disabled: true },
    ]);

    await moveFinger({ on: 'Cuisine', part: 0.1 });
    expect(screen.getByTestId('arrange-line', hidden)).toBeTruthy();
    expect(screen.queryByTestId('arrange-frame', hidden)).toBeNull();

    await liftFinger();
    expect(screen.queryByTestId('arrange-copy', hidden)).toBeNull();
    expect(screen.queryByTestId('arrange-line', hidden)).toBeNull();
    expect([0, 1, 2, 3].map(opacity)).toEqual([1, 1, 1, 1]);
  });

  test('a tick tells each new place under the finger, and nothing else', async () => {
    await showArrange({ categories: [CUISINE, MAISON, TECH] });
    const ticks = () => jest.mocked(impactAsync).mock.calls.length;

    await putFinger('Tech');
    const before = ticks();
    await moveFinger({ on: 'Cuisine' });
    expect(ticks()).toBe(before + 1);
    await moveFinger({ on: 'Cuisine', part: 0.55 });
    expect(ticks()).toBe(before + 1);
    await moveFinger({ on: 'Cuisine', part: 0.1 });
    expect(ticks()).toBe(before + 2);
    await liftFinger();
    expect(ticks()).toBe(before + 2);
  });

  test('let go, a category goes from where it was held to its place, and those it passed make room', async () => {
    await showArrange({ categories: [CUISINE, MAISON, TECH] });
    /** How far under its place the row comes from; null for one that does not move. */
    const comesFrom = (name: string): number | null => {
      for (let host = row(name).parent; host !== null; host = host.parent) {
        const { animationName } = styleOf(host) as {
          animationName?: { from: { transform: { translateY: number }[] } };
        };
        if (animationName !== undefined) {
          return animationName.from.transform[0]!.translateY;
        }
        if (host.props.testID === 'arrange-row') {
          return null;
        }
      }
      return null;
    };

    await dragRow('Tech', { on: 'Maison', part: 0.1 });

    expect(shown()).toEqual(['Cuisine', 'Tech', 'Maison']);
    expect(comesFrom('Maison')).toBeLessThan(0);
    expect(comesFrom('Tech')).not.toBeNull();
    expect(comesFrom('Cuisine')).toBeNull();
  });
});

describe('Three levels of ink raise what opens on a page', () => {
  test('The copy that is dragged is held', async () => {
    await showArrange({ categories: [CUISINE, MAISON, TECH, DEV] }, 'Tech');
    // The shelves are under it.
    const before = raisedIn(screen.root!);

    expect(await putFinger('Tech')).toBe(true);
    await moveFinger({ on: 'Cuisine' });

    const copy = screen.getByTestId('arrange-copy', { includeHiddenElements: true });
    const added = () => raisedIn(screen.root!).filter((host) => !before.includes(host));
    expect(added().map(({ props }) => props.testID)).toEqual(['arrange-copy']);
    expect(levelOf(copy)).toBe('held');
    expect(layersOf(copy)).toHaveLength(1);

    await liftFinger();
    expect(added()).toHaveLength(0);
    expect(raisedIn(screen.root!)).toHaveLength(before.length);
  });
});

describe('Terminé sends the whole arrangement once', () => {
  test('Terminé sends the moves and the orders', async () => {
    const app = await showArrange({ categories: [CUISINE, MAISON, PLANTES, TECH, DEV] });
    app.writes.answer(writeAnswers.noContent());
    const syncsBefore = app.server.requests.length;

    await dragRow('Tech', { on: 'Cuisine', part: 0.1 });
    await dragRow('Plantes', { on: 'Maison' });
    expect(app.writes.requests).toHaveLength(0);
    await press(button('Terminé'));
    await settle();

    expect(sent(app)).toEqual([
      [
        'PATCH',
        '/api/categories',
        {
          moves: [{ category_id: 5, parent_id: 4 }],
          orders: [{ parent_id: null, category_ids: [9, 2, 4] }],
        },
      ],
    ]);
    expect(app.pathname()).toBe('/library');
    expect(said.at(-1)).toBe('Catégories réorganisées');
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
    expect(alerts()).toEqual([]);
  });

  test('What was put back is not sent', async () => {
    const app = await showArrange({ categories: [CUISINE, TECH] });

    await dragRow('Tech', { on: 'Cuisine', part: 0.1 });
    await dragRow('Tech', { on: 'Cuisine', part: 0.9 });
    await press(button('Terminé'));
    await settle();

    expect(app.pathname()).toBe('/library');
    expect(app.writes.requests).toHaveLength(0);
  });

  test('Nothing is touched while the answer is awaited', async () => {
    const app = await showArrange({ categories: [CUISINE, PLANTES, TECH, DEV] });
    await dragRow('Tech', { on: 'Cuisine', part: 0.1 });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    const before = labels();

    await press(button('Terminé'));
    expect(screen.getByLabelText('Envoi au serveur…')).toBeVisible();
    await press(button('Terminé'));
    await settle(200);
    expect(await putFinger('Plantes')).toBe(false);
    await press(row('Tech'));
    await chooseAction(row('Plantes'), 'Monter');
    await press(button('Annuler'));

    expect(app.writes.requests).toHaveLength(1);
    expect(labels()).toEqual(before);
    expect(isShown(app)).toBe(true);
    held.release(writeAnswers.noContent());
    await settle();
    expect(app.pathname()).toBe('/library');
  });
});

describe('The work of the user is never lost in silence', () => {
  const techFirst = () => dragRow('Tech', { on: 'Cuisine', part: 0.1 });

  test('Annuler changes nothing', async () => {
    const app = await showArrange({ categories: [CUISINE, TECH] });
    await techFirst();

    await press(button('Annuler'));
    await settle();

    expect(said.at(-1)).toBe("Rien n'a changé");
    expect(alerts()).toEqual([]);
    expect(app.writes.requests).toHaveLength(0);
    expect(app.pathname()).toBe('/library');
    expect(shelved()).toEqual(['Cuisine', 'Tech']);
  });

  test('Another way out asks first', async () => {
    const app = await showArrange({ categories: [CUISINE, TECH] });
    await techFirst();

    await goBack();
    expect(
      alertsShown()
        .at(-1)
        ?.buttons.map(({ text }) => text),
    ).toEqual(['Continuer', 'Abandonner']);
    await pressAlertButton('Continuer');
    expect(isShown(app)).toBe(true);
    expect(shown()).toEqual(['Tech', 'Cuisine']);
    await goBack();
    await pressAlertButton('Abandonner');
    await settle();

    expect(alerts()).toEqual(['Abandonner ton rangement ?', 'Abandonner ton rangement ?']);
    expect(app.pathname()).toBe('/library');
    expect(shelved()).toEqual(['Cuisine', 'Tech']);
    expect(app.writes.requests).toHaveLength(0);
  });

  test('going back twice asks once, and not at all while the answer is awaited', async () => {
    const app = await showArrange({ categories: [CUISINE, TECH] });
    await techFirst();

    await goBack();
    await goBack();
    expect(alerts()).toEqual(['Abandonner ton rangement ?']);
    await pressAlertButton('Continuer');

    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await press(button('Terminé'));
    await goBack();
    expect(alerts()).toHaveLength(1);
    expect(isShown(app)).toBe(true);
    held.release(writeAnswers.noContent());
    await settle();
    expect(app.pathname()).toBe('/library');
  });

  /** « Terminé » pressed, a link opened over the screen, the answer, then the screen again. */
  async function acceptedUnderALink(): Promise<App> {
    const { router } = jest.requireActual<typeof import('expo-router')>('expo-router');
    const item = anItem();
    const app = await showArrange({ categories: [CUISINE, TECH], items: [item] });
    await techFirst();
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    // The sync after the write fails: the copy does not know the new order yet.
    app.server.answer(answers.noAnswer());
    const printed = captureConsole();

    await press(button('Terminé'));
    await act(async () => router.push(`/item/${item.id}`));
    await settle();
    expect(isShown(app)).toBe(false);
    // Once a run, expo-router says it of tabs stacked above a full screen, as any link does.
    expect(printed()).toMatch(/^(Route "\(tabs\)" has no presentation option[^\n]*)?$/);
    held.release(writeAnswers.noContent());
    await settle();
    // Out of the item, then of the tabs opened over the screen.
    await goBack();
    await goBack();
    expect(isShown(app)).toBe(true);
    return app;
  }

  test('accepted under a link opened over it, it closes without a question', async () => {
    const app = await acceptedUnderALink();

    await goBack();

    expect(alerts()).toEqual([]);
    expect(app.pathname()).toBe('/library');
  });

  test('accepted under a link, it asks again for what is changed since', async () => {
    const app = await acceptedUnderALink();

    await dragRow('Cuisine', { on: 'Tech' });
    await goBack();

    expect(alerts()).toEqual(['Abandonner ton rangement ?']);
    expect(isShown(app)).toBe(true);
  });

  test('without any change, going back asks nothing', async () => {
    const app = await showArrange({ categories: [CUISINE, TECH] });

    await goBack();

    expect(alerts()).toEqual([]);
    expect(app.pathname()).toBe('/library');
  });

  test('Without network the arrangement stays and can be sent again', async () => {
    const app = await showArrange({ categories: [CUISINE, TECH] });
    await techFirst();
    app.writes.networkOff = true;
    app.writes.answer(writeAnswers.noContent());

    await press(button('Terminé'));
    await settle();
    expect(alertsShown()).toMatchObject([
      {
        title: 'Pas de réseau',
        message: "Ton rangement reste à l'écran. Touche « Terminé » une fois connecté.",
      },
    ]);
    expect(shown()).toEqual(['Tech', 'Cuisine']);
    app.writes.networkOff = false;
    await press(button('Terminé'));
    await settle();

    expect(sent(app)).toEqual([
      ['PATCH', '/api/categories', { orders: [{ parent_id: null, category_ids: [9, 2] }] }],
    ]);
    expect(app.pathname()).toBe('/library');
  });

  test('An arrangement accepted without its answer is not sent twice', async () => {
    const app = await showArrange({ categories: [CUISINE, TECH] });
    await techFirst();
    app.writes.answer(writeAnswers.noAnswer());
    app.server.answer(
      answers.page(
        lastPage(
          {
            categories: [
              { ...TECH, position: 1 },
              { ...CUISINE, position: 2 },
            ],
          },
          'T3',
        ),
      ),
    );

    await press(button('Terminé'));
    await settle();
    expect(alerts()).toEqual(['Pas de réseau']);
    expect(app.writes.requests).toHaveLength(1);
    await press(button('Terminé'));
    await settle();

    expect(app.writes.requests).toHaveLength(1);
    expect(app.pathname()).toBe('/library');
    expect(shelved()).toEqual(['Tech', 'Cuisine']);
  });

  test('A category gone meanwhile leaves the rest of the work', async () => {
    const app = await showArrange({ categories: [CUISINE, MAISON, PLANTES, TECH] });
    await dragRow('Plantes', { on: 'Maison' });
    await techFirst();
    app.writes.answer(
      writeAnswers.problem(400, 'urn:hippo:problem:unknown-category'),
      writeAnswers.noContent(),
    );
    app.server.answer(answers.page(lastPage({ deletedCategories: [5] }, 'T3')));

    await press(button('Terminé'));
    await settle();
    expect(alertsShown()).toMatchObject([
      {
        title: CHANGED,
        message:
          "L'une d'elles a été modifiée entre-temps : rien n'a été enregistré. Vérifie ton rangement, puis touche « Terminé ».",
      },
    ]);
    expect(shown()).toEqual(['Tech', 'Cuisine', 'Maison']);
    await press(button('Terminé'));
    await settle();

    expect(sent(app).map(([, , body]) => body)).toEqual([
      {
        moves: [{ category_id: 5, parent_id: 4 }],
        orders: [{ parent_id: null, category_ids: [9, 2, 4] }],
      },
      { orders: [{ parent_id: null, category_ids: [9, 2, 4] }] },
    ]);
    expect(app.pathname()).toBe('/library');
  });

  test('A loop or a name taken meanwhile keeps the arrangement', async () => {
    const app = await showArrange({ categories: [CUISINE, TECH] });
    await techFirst();
    app.writes.answer(
      writeAnswers.problem(400, 'urn:hippo:problem:category-loop'),
      writeAnswers.problem(409, 'urn:hippo:problem:name-taken'),
    );

    for (const times of [1, 2]) {
      await press(button('Terminé'));
      await settle();
      expect(alerts()).toEqual(Array.from({ length: times }, () => CHANGED));
      expect(isShown(app)).toBe(true);
      expect(shown()).toEqual(['Tech', 'Cuisine']);
    }
  });

  test('A move that became impossible is taken out and said', async () => {
    const app = await showArrange({ categories: [CUISINE, MAISON, PLANTES, TECH] });
    await dragRow('Plantes', { on: 'Maison' });
    await techFirst();

    await app.syncs({ categories: [{ ...MAISON, parent_id: 5 }] });
    expect(alertsShown()).toMatchObject([TAKEN_OUT]);
    expect(shown()).toEqual(['Tech', 'Cuisine', 'Plantes']);
    await app.syncs({ categories: [aCategory(12, 'Photo')] });
    expect(alerts()).toHaveLength(1);
    app.writes.answer(writeAnswers.noContent());
    await press(button('Terminé'));
    await settle();

    expect(sent(app).map(([, , body]) => body)).toEqual([
      { orders: [{ parent_id: null, category_ids: [9, 2] }] },
    ]);
  });

  test.each([
    ['its category', 5],
    ['the one it went into', 4],
  ])('a move is said to be taken out when %s is gone', async (_name, gone) => {
    const app = await showArrange({ categories: [CUISINE, MAISON, PLANTES] });
    await dragRow('Plantes', { on: 'Maison' });

    await app.syncs({ deletedCategories: [gone] });

    expect(alertsShown()).toMatchObject([TAKEN_OUT]);
    expect(shown()).not.toContain('Plantes, dans Maison');
  });

  const UNKNOWN = writeAnswers.problem(400, 'urn:hippo:problem:unknown-category');

  test('what a refusal said is not said again when its sync comes', async () => {
    const app = await showArrange({ categories: [CUISINE, MAISON, PLANTES] });
    await dragRow('Plantes', { on: 'Maison' });
    app.writes.answer(UNKNOWN);
    app.server.answer(answers.noAnswer());

    await press(button('Terminé'));
    await settle();
    await dragRow('Maison', { on: 'Cuisine', part: 0.1 });
    await app.syncs({ deletedCategories: [5] });

    expect(alerts()).toEqual([CHANGED]);
    expect(shown()).toEqual(['Maison', 'Cuisine']);
  });

  test('what a sync takes out while the answer is awaited is said with it, once', async () => {
    const app = await showArrange({ categories: [CUISINE, MAISON, PLANTES] });
    await dragRow('Plantes', { on: 'Maison' });
    const held = app.writes.hold();
    app.writes.answer(held.answer);

    await press(button('Terminé'));
    await app.syncs({ deletedCategories: [5] });
    expect(alerts()).toEqual([]);
    held.release(UNKNOWN);
    await settle();

    expect(alerts()).toEqual([CHANGED]);
  });

  test('a move taken out long after a refusal is said', async () => {
    const app = await showArrange({ categories: [CUISINE, MAISON, PLANTES] });
    await dragRow('Plantes', { on: 'Maison' });
    app.writes.answer(UNKNOWN);

    await press(button('Terminé'));
    await settle();
    await app.syncs({ categories: [aCategory(12, 'Photo')] });
    await app.syncs({ deletedCategories: [4] });

    expect(alertsShown()).toMatchObject([{ title: CHANGED }, TAKEN_OUT]);
  });

  test('a category placed again, then lost again, is said again', async () => {
    const app = await showArrange({ categories: [CUISINE, MAISON, PLANTES, TECH] });
    await dragRow('Plantes', { on: 'Maison' });
    await app.syncs({ deletedCategories: [4] });
    expect(alertsShown()).toMatchObject([TAKEN_OUT]);

    await dragRow('Plantes', { on: 'Tech' });
    await app.syncs({ deletedCategories: [9] });

    expect(alertsShown()).toMatchObject([TAKEN_OUT, TAKEN_OUT]);
    expect(shown()).toEqual(['Cuisine', 'Plantes']);
  });

  test('a category gone that was not moved is not said', async () => {
    const app = await showArrange({ categories: [CUISINE, MAISON, TECH] });
    await techFirst();

    await app.syncs({ deletedCategories: [4] });

    expect(alerts()).toEqual([]);
    expect(shown()).toEqual(['Tech', 'Cuisine']);
  });

  test('during a drag, what is taken out is said once it ends', async () => {
    const app = await showArrange({ categories: [CUISINE, MAISON, PLANTES, TECH] });
    await dragRow('Plantes', { on: 'Maison' });
    await settle(100);

    await putFinger('Tech');
    await moveFinger({ on: 'Cuisine', part: 0.1 });
    await app.syncs({ deletedCategories: [4] });
    expect(alerts()).toEqual([]);
    await liftFinger();

    expect(alertsShown()).toMatchObject([TAKEN_OUT]);
    expect(shown()).toEqual(['Tech', 'Cuisine', 'Plantes']);
  });

  test('a category gone while it was dragged is said', async () => {
    const app = await showArrange({ categories: [CUISINE, MAISON, TECH] });

    await putFinger('Tech');
    await moveFinger({ on: 'Maison' });
    await app.syncs({ deletedCategories: [9] });
    await liftFinger();

    expect(alertsShown()).toMatchObject([TAKEN_OUT]);
    expect(shown()).toEqual(['Cuisine', 'Maison']);
  });

  test('A server that does not know the gesture is said', async () => {
    const app = await showArrange({ categories: [CUISINE, TECH] });
    await techFirst();
    app.writes.answer(writeAnswers.problem(404));

    await press(button('Terminé'));
    await settle();

    expect(alertsShown()).toMatchObject([
      {
        title: 'Serveur pas encore à jour',
        message:
          'Il ne sait pas encore enregistrer un rangement. Réessaie après sa mise à jour de la nuit.',
      },
    ]);
    expect(isShown(app)).toBe(true);
    expect(shown()).toEqual(['Tech', 'Cuisine']);
  });

  test('A category that appears meanwhile is shown at its place', async () => {
    const photo = aCategory(12, 'Photo', { status: 'proposed' });
    const app = await showArrange({ categories: [CUISINE, TECH, aCategory(3, 'IA')] });
    await techFirst();
    await settle(100);

    expect(await putFinger('IA')).toBe(true);
    await moveFinger({ on: 'Tech' });
    await app.syncs({ categories: [photo] });
    expect(shown()).toEqual(['Tech', 'Cuisine', 'IA']);
    await liftFinger();

    expect(shown()).toEqual(['Tech', 'IA, dans Tech', 'Cuisine', 'Photo']);
  });
});

describe('A category is arranged without dragging', () => {
  test('VoiceOver moves a category up and down', async () => {
    await showArrange({ categories: [CUISINE, PLANTES, TECH] });

    await chooseAction(row('Tech'), 'Monter');

    expect(shown()).toEqual(['Cuisine', 'Tech', 'Plantes']);
    expect(said).toEqual(['Ordre changé, 2 sur 3']);
    expect(labels()[1]).toBe('Tech, 0 élément, 2 sur 3');
    expect(actionsOf(row('Cuisine'))).toEqual(['Descendre', 'Déplacer vers…']);
    expect(actionsOf(row('Tech'))).toEqual(['Monter', 'Descendre', 'Déplacer vers…']);
    expect(actionsOf(row('Plantes'))).toEqual(['Monter', 'Déplacer vers…']);

    await chooseAction(row('Cuisine'), 'Descendre');
    expect(shown()).toEqual(['Tech', 'Cuisine', 'Plantes']);
  });

  test('VoiceOver moves a category elsewhere', async () => {
    const app = await showArrange({ categories: [CUISINE, MAISON, MENAGE] });
    const places = () => within(screen.getByTestId('places'));
    const offered = () =>
      places()
        .getAllByRole('button')
        .map((place) => place.props.accessibilityLabel);
    const ROOT = 'Tout en haut, sans parent';

    await chooseAction(row('Cuisine'), 'Déplacer vers…');
    expect(offered()).toEqual([ROOT, 'Maison', 'Ménage, dans Maison']);
    // The list stays under the places, unread.
    expect(arrange().queryAllByTestId('arrange-category')).toEqual([]);
    await press(places().getByRole('button', { name: 'Maison' }));
    expect(screen.queryByTestId('places')).toBeNull();
    await chooseAction(row('Ménage'), 'Déplacer vers…');
    await press(places().getByRole('button', { name: ROOT }));

    expect(said).toEqual(['Cuisine est dans Maison', 'Ménage est tout en haut']);
    expect(shown()).toEqual(['Maison', 'Cuisine, dans Maison', 'Ménage']);
    expect(app.writes.requests).toHaveLength(0);
  });

  test('a name taken there is said, and the places stay; the way back changes nothing', async () => {
    const menage = aCategory(13, 'ménage');
    await showArrange({ categories: [menage, MAISON, MENAGE] });

    await chooseAction(row('ménage'), 'Déplacer vers…');
    await press(within(screen.getByTestId('places')).getByRole('button', { name: 'Maison' }));
    expect(alerts()).toEqual([
      '« ménage » existe déjà sous Maison. Pour réunir les deux, fusionne-les.',
    ]);
    expect(screen.getByTestId('places')).toBeVisible();
    await press(button('Organiser'));

    expect(screen.queryByTestId('places')).toBeNull();
    expect(shown()).toEqual(['Maison', 'ménage']);
  });
});

describe.each(SHOWN)('Every list of categories has the same order, %s', (shown, scale) => {
  beforeEach(() => setPhone(402, scale));

  test('Every list follows the order of the user', async () => {
    const categories: Category[] = [
      { ...ACTUS, position: 3 },
      { ...CUISINE, position: 2 },
      { ...DEV, position: 2 },
      { ...IA, position: 1 },
      { ...TECH, position: 1 },
      aCategory(14, 'Zoo'),
    ];
    const item = anItem({ title: 'Un cliché' });
    const { router } = jest.requireActual<typeof import('expo-router')>('expo-router');
    const app = await renderApp({
      content: { categories, items: [item] },
      server: (server) => server.answer(answers.noAnswer()),
    });
    app.writes.networkOff = true;
    const ORDER = ['Tech', 'IA', 'Dev', 'Cuisine', 'Actus'];
    /** Those of the order shown by a screen, in its order. */
    const listed = () => {
      const top = screen.root?.queryAll((node) => node.type === 'RNSScreen').at(-1);
      return within(top!)
        .getAllByLabelText(/./)
        .map((choice) => String(choice.props.accessibilityLabel).split(', ')[0])
        .filter((name) => ORDER.includes(name ?? ''));
    };
    const open = async (url: Parameters<typeof router.push>[0]) => {
      await act(async () => router.push(url));
      await settle();
    };
    const back = async () => {
      await act(async () => router.back());
      await settle();
    };

    await pressTab('library');
    await press(shelf('Tech'));
    // Two tiles by line, and what Tech unfolds under its own.
    expect(shelved()).toEqual(
      shown === 'in tiles' ? ['Tech', 'Cuisine', 'IA', 'Dev', 'Actus', 'Zoo'] : [...ORDER, 'Zoo'],
    );

    await open('/arrange?unfolded=9');
    expect(listed()).toEqual(ORDER);
    await back();

    await open('/filter?of=search');
    await press(button('Catégorie, Toutes'));
    expect(listed()).toEqual(ORDER);
    await back();

    await open(`/filing/${item.id}`);
    // Its name files the item: it unfolds by its arrow.
    await chooseAction(button(/^Tech, /), 'Déplier');
    expect(listed()).toEqual(ORDER);
    await back();

    await open('/category/new');
    expect(listed()).toEqual(ORDER);
    await back();

    for (const url of ['/category/14?tab=place', '/merge/category/14'] as const) {
      await open(url);
      expect(listed()).toEqual(ORDER);
      await back();
    }

    await press(inLibraryList().getByRole('button', { name: /^Tout Tech, / }));
    await settle();
    const chips = inLibraryList().getAllByTestId('subcategory');
    expect(chips.map((chip) => allTexts(chip).map(textOf).join(''))).toEqual([
      'Tout',
      'IA 0',
      'Dev 0',
    ]);
  });
});
