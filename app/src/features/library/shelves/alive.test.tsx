// What already lived in the library, all together and still there (living-library, proposal « What stays
// alive »), on the app's real routes and the real engine of Reanimated. Each has its own tests.
import { givenAnimation, drawnStyle, resetReducedMotion } from '@/testing/motion';
import { resetTransition, runBack } from '@/testing/transition';
import '@/ui/motion/Landing';
import '@/ui/motion/Parted';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { within } from 'expo-router/testing-library';
import { setFontScale, setPhone } from '@/features/library/__fixtures__/entries';
import { aCategory, anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  endOpening,
  endReturn,
  grownScreens,
  inTab,
  press,
  pressTab,
  renderApp,
  settle,
  startReturn,
  typeSearch,
} from '@/testing/renderApp';

jest.unmock('react-native-reanimated');

jest.mock('@/ui/motion/useTransitionValues', () => ({
  useTransitionValues: () =>
    jest.requireActual<typeof import('@/testing/transition')>('@/testing/transition').transition,
}));

const hidden = { includeHiddenElements: true };
const NAMES = ['Tech', 'Maison', 'Cuisine', 'Voyages'];

const shelves = () => within(inTab('library').getAllByTestId('library-list', hidden)[0]!);
const tile = (name: string) =>
  shelves().getByRole('button', { name: new RegExp(`^${name}, `), ...hidden });
const seen = () =>
  shelves()
    .getAllByTestId('tile-line', hidden)
    .map((line) => drawnStyle(line).opacity);
const settling = () =>
  shelves()
    .getAllByTestId('landing-card', hidden)
    .filter((card) => givenAnimation(card) !== null);

beforeEach(async () => {
  resetReducedMotion();
  resetTransition();
  await setPhone(402);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

test('Nothing that lived has left the library', async () => {
  const app = await renderApp({
    content: {
      categories: NAMES.map((name, index) => aCategory(index + 1, name, { position: index })),
      items: [anItem({ title: 'Tarte', category_id: 1 })],
    },
  });
  await pressTab('library');

  // The curves of each tile, and the way to « Plonger » among the shelves.
  for (const name of NAMES) {
    expect(within(tile(name)).getByTestId('ink-pattern-image', hidden)).toBeTruthy();
  }
  expect(tile('Plonger dans ta mémoire')).toBeTruthy();

  // The page grows from the tile, whose neighbours make room.
  await press(tile('Tech'));
  expect(app.pathname()).toBe('/list');
  expect(grownScreens()).toEqual(['/list']);
  await settle(460);
  expect(seen()).toEqual([1, 0.25]);
  await endOpening();
  // Its header, its curves and its ink line.
  for (const drawing of ['category-fill', 'ink-pattern-image', 'ink-line']) {
    expect(inTab('library').getAllByTestId(drawing, hidden).length).toBeGreaterThan(0);
  }

  // The tile settles as its page is back in it, with its outline of ink, and the neighbours come back.
  await startReturn();
  await runBack();
  expect(settling()).toHaveLength(1);
  expect(shelves().getAllByTestId('landing-ring', hidden)).toHaveLength(1);
  await settle(460);
  await endReturn();
  await settle(1_000);
  expect(seen()).toEqual([1, 1]);

  // The mascot of a search that finds nothing.
  await typeSearch('introuvable');
  await settle();
  expect(shelves().getByText('Aucun résultat')).toBeVisible();
  expect(shelves().getAllByTestId('mascot', hidden)).toHaveLength(1);
});
