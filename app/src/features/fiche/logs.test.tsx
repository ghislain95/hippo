// The fiche logs nothing (ADR-0027): no fiche text, annotation, typed tag, capture note nor token
// in any console output, on any action of the fiche, even when every write fails.
import { fireEvent, screen } from 'expo-router/testing-library';
import { Linking } from 'react-native';

import {
  openKind,
  pressReturn,
  save,
  typeText,
} from '@/features/classification/sheet/__fixtures__/filingSheet';
import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { answers, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { aComparison, anItem, aSearch, lastPage } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureConsole } from '@/testing/captureConsole';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  chooseFromMenu,
  goBack,
  inTab,
  layOutFiche,
  press,
  pressAlertButton,
  scrollFiche,
  settle,
  within,
} from '@/testing/renderApp';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('The fiche logs nothing', () => {
  test('The fiche logs no content', async () => {
    const printed = captureConsole();
    const item = anAnalysedItem(genericExample(), {
      title: 'Tarte tatin',
      annotations: 'secret',
      user_note: 'Note de capture confidentielle',
      note_added: 'Une remarque confidentielle.',
      note_left_out: 'une partie confidentielle',
      read_status: 'in_progress',
      read_progress: 0.1,
    });
    const image = anItem({
      title: 'Photo du gâteau',
      kind: 'image',
      url: null,
      site_name: null,
      assets: [{ id: 'A7', mime_type: 'image/png', width: 800, height: 600, size_bytes: 5_000 }],
    });
    await openFiche([item, image], {
      writes: (writes) => {
        writes.fallback = () => writeAnswers.problem(500);
      },
    });
    const fiche = within(screen.getByTestId('fiche-scroll'));

    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(1_100);
    await settle(5_000);
    await press(fiche.getByRole('button', { name: 'Modifier les annotations' }));
    await fireEvent.changeText(screen.getByLabelText('Annotations'), 'secret encore');
    await press(screen.getByRole('button', { name: 'Enregistrer' }));
    await chooseFromMenu('Épingler');
    await chooseFromMenu('Corriger…');
    await openKind('Tags');
    await typeText('Tagsecret Typé');
    await pressReturn();
    await save();
    expect(fiche.getByText('tagsecret-type')).toBeVisible();
    await goBack();
    await settle();
    // An image that does not load: its request holds the token.
    await press(inTab('library').getByRole('button', { name: /^Photo du gâteau/ }));
    await fireEvent(screen.getByTestId('item-image'), 'error', {
      nativeEvent: { error: `Bearer ${TEST_TOKEN}` },
    });
    expect(screen.getByText('Image disponible avec le réseau')).toBeVisible();
    await goBack();
    await settle();

    const output = printed();
    for (const content of [
      'Tarte tatin',
      'secret',
      'confidentielle',
      'tagsecret',
      'Tagsecret',
      'gâteau',
      genericExample().summary,
      TEST_TOKEN,
    ]) {
      expect(output).not.toContain(content);
    }
  });

  test('The sheet and the requests log nothing', async () => {
    const printed = captureConsole();
    jest
      .mocked(Linking.openURL)
      .mockRejectedValueOnce(new Error('Unable to open URL: https://trivio.example/prix'));
    const other = anAnalysedItem(genericExample(), { title: 'Parlotte, dictée vocale' });
    const rows = [{ aspect: 'Tarif', here: '12 € par mois', other: 'Gratuite' }];
    const item = anAnalysedItem(genericExample(), {
      title: 'Installer Fictor',
      user_note: 'mot secret',
      read_status: 'read',
      read_progress: 1,
      requests: [
        aSearch({ state: 'waiting', state_at: '', answer: null }),
        aComparison([{ item_id: other.id, rows }]),
      ],
    });
    const app = await openFiche([item, other], {
      server: (server) => {
        server.fallback = () => answers.page(lastPage({}, 'T2'));
      },
      writes: (writes) => {
        writes.fallback = () => writeAnswers.problem(500);
      },
    });
    const fiche = () => within(screen.getByTestId('fiche-scroll'));

    await app.syncs({ items: [{ ...item, requests: [aSearch(), item.requests[1]!] }] });
    await press(fiche().getByText('trivio.example'));
    expect(fiche().getByText("Impossible d'ouvrir le lien.")).toBeVisible();
    await press(fiche().getByRole('button', { name: 'Retirer la réponse à ta recherche' }));
    await pressAlertButton('Retirer');
    await settle();
    expect(alertsShown().at(-1)?.title).toBe('Hippo a refusé');
    await chooseFromMenu('Ma note');
    await fireEvent.changeText(screen.getByLabelText('Ma note'), 'cherche confidentiel');
    await press(screen.getByRole('button', { name: 'Enregistrer' }));
    await settle();
    await pressAlertButton('Maintenant, plein tarif');
    await settle(15_000);

    expect(app.writes.requests.map(({ method }) => method)).toEqual(
      expect.arrayContaining(['DELETE', 'PATCH']),
    );
    const output = printed();
    for (const content of [
      'secret',
      'confidentiel',
      'Fictor',
      'Trivio',
      'trivio',
      'Parlotte',
      'Tarif',
      'Gratuite',
      '12 €',
      TEST_TOKEN,
    ]) {
      expect(output).not.toContain(content);
    }
  });
});
