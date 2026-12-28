// The header of the card leaves it for the category just created (category-card design D11): one header is
// seen, not two. On the app's real routes, with a card that does not close, which its test has to see.
import { act, screen } from 'expo-router/testing-library';
import { View, type ViewProps } from 'react-native';

import { setPhone } from '@/features/library/__fixtures__/entries';
import { aCategory } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import { press, settle, styleOf } from '@/testing/renderApp';
import { resetSettings, tellSetting } from '@/testing/settings';

import { action, actionLabel, openNew, type } from '../__fixtures__/categoryCard';
import { showShelves } from '../__fixtures__/shelves';

/** What the card shows of its header when it is told to close. */
let closedWith: unknown[] = [];
const mockClosed = () => closedWith.push(opacity());

jest.mock('../useCloseSheet', () => ({
  ...jest.requireActual<typeof import('../useCloseSheet')>('../useCloseSheet'),
  useCloseSheet: () => () => mockClosed(),
}));

const hidden = { includeHiddenElements: true };
const opacity = () => styleOf(screen.getByTestId('card-header', hidden)).opacity;
const flies = () => screen.queryByTestId('category-flight', hidden) !== null;

/** Creates Jardin from the shelves; `placed`: iOS has laid the header out. */
async function create({ placed = true, still = false } = {}): Promise<void> {
  const { prototype } = View as unknown as { prototype: { getBoundingClientRect: () => object } };
  jest.spyOn(prototype, 'getBoundingClientRect').mockImplementation(function (this: {
    props: ViewProps;
  }) {
    const height = placed && this.props.testID === 'card-header' ? 420 : 0;
    return { x: 0, y: 0, width: 402, height };
  });
  const app = await showShelves({ content: { categories: [aCategory(2, 'Cuisine')] } });
  app.writes.answer(writeAnswers.created(aCategory(12, 'Jardin')));
  await openNew();
  await type('Nom', 'Jardin');
  expect(opacity()).toBe(1);
  if (still) {
    await act(async () => tellSetting('reduceMotionChanged', true));
  }
  await press(action());
}

beforeEach(async () => {
  closedWith = [];
  resetSettings();
  await setPhone(402);
});
afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

test('it is no longer in the card while it flies, and is back in one that stays open', async () => {
  await create();
  expect(flies()).toBe(true);
  expect(opacity()).toBe(0);
  // Not before: iOS closes a picture of the card, taken then.
  await settle(50);
  expect(closedWith).toEqual([0]);

  // The tree has it by now: the card does not say that its name is taken.
  expect(actionLabel()).toBe('Envoi au serveur…');

  await settle(700);
  expect(flies()).toBe(false);
  expect(opacity()).toBe(1);
});

test.each([
  ['a header that is not laid out', { placed: false }],
  ['reduced motion', { still: true }],
])('it stays in the card when nothing flies: %s', async (_, options) => {
  await create(options);
  expect(flies()).toBe(false);
  expect(opacity()).toBe(1);
});
