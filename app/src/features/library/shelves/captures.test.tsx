// « À envoyer » at the top of the shelves (library-shelves, RG-06, RG-96).
import { setFontScale, setPhone, SHOWN } from '@/features/library/__fixtures__/entries';
import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureLink, captureNote } from '@/features/capture/__fixtures__/sheet';
import {
  inTab,
  inTop,
  listedTitles,
  openList,
  pressTab,
  renderApp,
  settle,
  textOf,
  topTitle,
  typeSearch,
  type AppOptions,
} from '@/testing/renderApp';

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

const library = () => inTab('library');
const TITLE = 'À envoyer · 1';

async function offlineLibrary(content: AppOptions['content'], capture: () => Promise<void>) {
  await renderApp({
    content,
    writes: (writes) => {
      writes.networkOff = true;
    },
  });
  await capture();
  await pressTab('library');
  await settle();
}

describe.each(SHOWN)('The shelves show the captures to send first, %s', (_, scale) => {
  beforeEach(() => setPhone(402, scale));

  test('The block is above the shortcuts', async () => {
    await offlineLibrary({ items: [anItem(), anItem()] }, () =>
      captureLink('https://example.com/a'),
    );

    const shown = [TITLE, 'À lire'];
    expect(
      library()
        .getAllByText(/./)
        .map(textOf)
        .filter((text) => shown.includes(text)),
    ).toEqual(shown);
    expect(library().getByText(TITLE)).toBeVisible();
    expect(library().getByRole('button', { name: 'Tous les éléments, 2 éléments' })).toBeVisible();
  });

  test('A search hides the block and does not find the capture', async () => {
    await offlineLibrary({ items: [anItem({ title: 'Pain' })] }, () => captureNote('levain'));
    expect(library().getByText(TITLE)).toBeVisible();

    await typeSearch('levain');
    await settle();

    expect(library().queryByText(TITLE)).toBeNull();
    expect(library().getByText('Aucun résultat')).toBeVisible();
    expect(listedTitles()).toEqual([]);
  });

  test('A list does not show the block', async () => {
    await offlineLibrary({ items: [anItem({ title: 'Élément 1' })] }, () =>
      captureLink('https://example.com/a'),
    );
    expect(library().getByText(TITLE)).toBeVisible();

    await openList({ kind: 'toRead' });

    expect(topTitle('library')).toBe('À lire');
    expect(listedTitles()).toEqual(['Élément 1']);
    expect(inTop('library').queryByText(TITLE)).toBeNull();
  });
});
