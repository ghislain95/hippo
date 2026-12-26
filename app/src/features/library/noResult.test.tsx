// The drawing of a search that finds nothing (capture-and-states design, « Worst cases »): there from
// one letter to the next, on a real copy and real routes.
import { screen } from 'expo-router/testing-library';
import type { ComponentProps } from 'react';

import { aCategory, anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  inTab,
  openList,
  press,
  pressTab,
  renderApp,
  settle,
  typeSearch,
} from '@/testing/renderApp';

import { setFontScale } from './__fixtures__/entries';
import { heldCopy } from './__fixtures__/heldCopy';

const mockMounts = { count: 0 };

jest.mock('@/ui/art/Mascot', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  const { Mascot: Drawn } = jest.requireActual<typeof import('@/ui/art/Mascot')>('@/ui/art/Mascot');
  function Mascot(props: ComponentProps<typeof Drawn>) {
    const { pose } = props;
    useEffect(() => {
      // That of the scene of Aujourd'hui, in the tab beside, is awake.
      mockMounts.count += pose === 'diving' ? 1 : 0;
    }, [pose]);
    return <Drawn {...props} />;
  }
  return { Mascot };
});

beforeEach(async () => {
  await setFontScale(1);
  mockMounts.count = 0;
});

afterEach(async () => {
  await setFontScale();
  await tearDown();
});

/** The mascot that swims in the sea of the shelves dives too. */
const forgetTheSea = () => {
  mockMounts.count = 0;
};

/** Types these texts one after another, the copy answering each. */
async function type(...texts: string[]): Promise<void> {
  for (const text of texts) {
    await typeSearch(text);
    await settle(50);
  }
}

const PLACES = [
  ['a list', () => openList({ kind: 'all' })],
  ['the shelves', () => pressTab('library')],
] as const;

describe.each(PLACES)('In %s', (_place, show) => {
  const texts = () => inTab('library');
  const open = async () => {
    await show();
    forgetTheSea();
  };

  test('a search typed letter by letter without result keeps its drawing', async () => {
    await renderApp({ content: { items: [anItem({ title: 'Tarte' })] } });
    await open();
    await type('z', 'za', 'zan', 'zanz', 'zan');

    expect(texts().getByText('Aucun résultat')).toBeVisible();
    expect(mockMounts.count).toBe(1);
  });

  test('a letter that finds something takes it away, and the next one draws it again', async () => {
    await renderApp({ content: { items: [anItem({ title: 'Tarte' })] } });
    await open();
    await type('tarx');
    expect(mockMounts.count).toBe(1);

    await type('tar');
    expect(texts().queryByText('Aucun résultat')).toBeNull();
    expect(texts().getByText('Tarte')).toBeVisible();

    await type('tarx');
    expect(texts().getByText('Aucun résultat')).toBeVisible();
    expect(mockMounts.count).toBe(2);
  });

  test('a search erased then begun again does not show the former answer', async () => {
    await renderApp({ content: { items: [anItem({ title: 'Tarte' })] } });
    await open();
    await type('zan');
    await press(texts().getByRole('button', { name: 'Effacer la recherche' }));
    await settle(50);
    expect(texts().queryByText('Aucun résultat')).toBeNull();

    await typeSearch('t');
    expect(texts().queryByText('Aucun résultat')).toBeNull();
    await settle(50);
    expect(texts().getByText('Tarte')).toBeVisible();
  });
});

test('a search erased does not say that the list is empty before the copy answers', async () => {
  const copy = heldCopy();
  await renderApp({
    content: {
      categories: [aCategory(3, 'Cuisine')],
      items: [anItem({ title: 'Tarte', category_id: 3 })],
    },
    openDb: copy.openDb,
  });
  await openList({ kind: 'category', id: 3, name: 'Cuisine', colour: '#3A5BC7' });
  await type('zan');
  // Long enough for TanStack to forget the list read before the search; that of every item is kept
  // by the shelves.
  await settle(6 * 60_000);
  copy.hold();
  await press(inTab('library').getByRole('button', { name: 'Effacer la recherche' }));
  expect(inTab('library').queryByText('Rien ici')).toBeNull();
  expect(inTab('library').queryByText('Aucun résultat')).toBeNull();

  copy.release();
  await settle(50);
  expect(inTab('library').getByText('Tarte')).toBeVisible();
});

test('the first letter in an empty category says nothing before the copy answers', async () => {
  const copy = heldCopy();
  await renderApp({
    content: { categories: [aCategory(3, 'Cuisine')], items: [anItem({ title: 'Tarte' })] },
    openDb: copy.openDb,
  });
  await openList({ kind: 'category', id: 3, name: 'Cuisine', colour: '#3A5BC7' });
  expect(inTab('library').getByText('Rien ici')).toBeVisible();
  forgetTheSea();

  copy.hold();
  await type('z');
  expect(inTab('library').queryByText('Aucun résultat')).toBeNull();

  copy.release();
  await settle(50);
  expect(inTab('library').getByText('Aucun résultat')).toBeVisible();
  expect(mockMounts.count).toBe(1);
});

test('from a filter without result to another, the drawing stays', async () => {
  await renderApp({ content: { items: [anItem({ title: 'Tarte' })] } });
  await openList({ kind: 'all' });
  forgetTheSea();
  for (const filter of ['Épinglés', 'À lire']) {
    const [open] = inTab('library').getAllByRole('button', { name: 'Filtrer' });
    await press(open!);
    await press(screen.getByRole('button', { name: filter }));
    await press(screen.getByRole('button', { name: 'OK' }));
    expect(inTab('library').getByText('Aucun résultat')).toBeVisible();
  }
  expect(mockMounts.count).toBe(1);
});
