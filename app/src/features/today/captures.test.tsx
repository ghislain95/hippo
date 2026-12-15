// « À envoyer » at the top of Aujourd'hui (today delta of app-capture, RG-06, RG-70).
import { anItem } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureLink, captureNote } from '@/features/capture/__fixtures__/sheet';
import type { FakeWrites } from '@/testing/fakeWrites';
import { inTab, renderApp, textOf } from '@/testing/renderApp';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const networkOff = (writes: FakeWrites) => {
  writes.networkOff = true;
};
/** Those of these texts Aujourd'hui shows, from its top. */
const order = (texts: string[]) =>
  inTab('today')
    .getAllByText(/./)
    .map(textOf)
    .filter((text) => texts.includes(text));

describe("Aujourd'hui shows the captures to send first", () => {
  test('The captures come before the review', async () => {
    await renderApp({
      content: {
        items: [anItem({ title: 'Élément 1', analyzed_at: '2026-12-03T02:00:00Z' })],
        lastReviewAt: '2026-12-02T08:00:00Z',
      },
      writes: networkOff,
    });

    await captureLink('https://example.com/a');

    const texts = ['À envoyer · 1', 'Revue de la nuit', 'À lire'];
    expect(order(texts)).toEqual(texts);
    expect(inTab('today').getByText('À envoyer · 1')).toBeVisible();
  });

  test('A capture made before the first sync is shown', async () => {
    await renderApp({
      writes: networkOff,
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
    });

    await captureNote('Idée');

    const texts = ['À envoyer · 1', 'Serveur injoignable'];
    expect(order(texts)).toEqual(texts);
  });

  test('« Rien à lire » does not depend on the captures', async () => {
    await renderApp({ content: {}, writes: networkOff });

    await captureNote('Idée');

    const texts = ['À envoyer · 1', 'Rien à lire'];
    expect(order(texts)).toEqual(texts);
  });
});
