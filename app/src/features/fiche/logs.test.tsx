// The fiche logs nothing (ADR-0027): no fiche text, annotation, typed tag, capture note nor token
// in any console output, on any action of the fiche, even when every write fails.
import { fireEvent, screen } from 'expo-router/testing-library';

import {
  openKind,
  pressReturn,
  save,
  typeText,
} from '@/features/classification/sheet/__fixtures__/filingSheet';
import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureConsole } from '@/testing/captureConsole';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  chooseFromMenu,
  goBack,
  inTab,
  layOutFiche,
  press,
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
});
