// « À envoyer » at the top of the library (library delta of app-capture, RG-06, RG-96).
import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureLink, captureNote } from '@/features/capture/__fixtures__/sheet';
import {
  inTab,
  listedTitles,
  press,
  pressTab,
  renderApp,
  settle,
  textOf,
  typeSearch,
  type AppOptions,
} from '@/testing/renderApp';

afterEach(async () => {
  jest.restoreAllMocks();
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

describe('The library shows the captures to send above its cards', () => {
  test('The block is above the cards', async () => {
    const items = [
      anItem({ title: 'Élément 1', created_at: '2026-11-02T10:00:00Z' }),
      anItem({ title: 'Élément 2', created_at: '2026-11-01T10:00:00Z' }),
    ];
    await offlineLibrary({ items }, () => captureLink('https://example.com/a'));

    const texts = [TITLE, 'Élément 1', 'Élément 2'];
    expect(
      library()
        .getAllByText(/./)
        .map(textOf)
        .filter((text) => texts.includes(text)),
    ).toEqual(texts);
    expect(library().getByText(TITLE)).toBeVisible();
    expect(listedTitles()).toHaveLength(2);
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

  test('A filter hides the block', async () => {
    await offlineLibrary({ items: [anItem({ title: 'Élément 1' })] }, () =>
      captureLink('https://example.com/a'),
    );

    await press(library().getByRole('button', { name: 'À lire' }));
    await settle();

    expect(library().queryByText(TITLE)).toBeNull();
    // The count is the one of the items found.
    expect(library().getByText('1 résultat')).toBeVisible();
  });
});
