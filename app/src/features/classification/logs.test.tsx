import { fireEvent, screen, within } from 'expo-router/testing-library';

import { aCategory, anItem, aTag } from '@/features/offline/__fixtures__/builders';
import { TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureConsole } from '@/testing/captureConsole';
import { writeAnswers } from '@/testing/fakeWrites';
import { alertsShown, chooseAction, press, pressAlertButton, settle } from '@/testing/renderApp';

import { row, showShelves, tagRow } from './__fixtures__/shelves';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('Managing logs nothing', () => {
  test('Managing logs no name', async () => {
    const printed = captureConsole();
    const app = await showShelves({
      content: {
        categories: [aCategory(2, 'Tarte tatin')],
        tags: [aTag(6, 'vinaigre'), aTag(7, 'cuisson')],
        items: [anItem({ tag_ids: [6, 7] })],
      },
    });
    app.writes.answer(writeAnswers.problem(400), writeAnswers.noAnswer());

    await chooseAction(row('Tarte tatin'), 'Modifier…');
    await fireEvent.changeText(screen.getByLabelText('Nom'), 'Pâtisserie');
    await press(screen.getByRole('button', { name: 'Enregistrer' }));
    await settle();
    expect(alertsShown().at(-1)?.title).toBe('Hippo a refusé');
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await pressAlertButton('Abandonner');

    await chooseAction(tagRow('vinaigre'), 'Fusionner dans…');
    await press(
      within(screen.getByTestId('merge-targets')).getByRole('button', { name: /^cuisson, / }),
    );
    await pressAlertButton('Fusionner');
    await settle();
    expect(alertsShown().at(-1)?.title).toBe('Serveur injoignable');
    await pressAlertButton('Annuler');
    await settle();

    expect(app.writes.requests).toHaveLength(2);
    for (const secret of ['Tarte', 'Pâtisserie', 'vinaigre', TEST_TOKEN]) {
      expect(printed()).not.toContain(secret);
    }
  });
});
