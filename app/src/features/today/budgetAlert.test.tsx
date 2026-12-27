// The budget alert at the head of Aujourd'hui (settings design D3, D4): the statistics read when
// Aujourd'hui is shown, the alert pressed opens Réglages.
import { screen } from 'expo-router/testing-library';

import { anItem } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { statsAnswers } from '@/testing/fakeStats';
import { headerTitles, inTab, press, renderApp, textOf } from '@/testing/renderApp';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const today = () => inTab('today');
const ALERT_TITLE = 'Budget du mois atteint';
/** The alert of Aujourd'hui: a button, which opens Réglages. */
const budgetAlert = () => today().getByRole('button', { name: /^Budget du mois atteint/ });

describe("Aujourd'hui alerts when the budget is reached", () => {
  test("The budget reached heads Aujourd'hui", async () => {
    await renderApp({
      content: { items: [anItem({ title: 'Élément 1' })] },
      stats: statsAnswers.stats({ budget_reached: true }),
      now: '2026-12-07T10:00:00+01:00',
      server: (server) => server.answer(answers.noAnswer()),
    });

    const alert = budgetAlert();
    expect(alert).toHaveTextContent(ALERT_TITLE, { exact: false });
    expect(alert).toHaveTextContent(
      "Plus aucune analyse jusqu'au 1er janvier. Les éléments restent dans la file.",
      { exact: false },
    );
    // Under the sync line, above the blocks.
    const order = today()
      .getAllByText(new RegExp(`^(${ALERT_TITLE}|À lire)$|^Hors ligne`))
      .map(textOf)
      .map((text) => (text.startsWith('Hors ligne') ? 'sync' : text));
    expect(order).toEqual(['sync', ALERT_TITLE, 'À lire']);
  });

  test('No alert under the budget', async () => {
    await renderApp({
      content: { items: [anItem({ title: 'Élément 1' })] },
      stats: statsAnswers.stats({ budget_reached: false }),
    });

    expect(today().queryByText(ALERT_TITLE)).toBeNull();
  });

  test('No alert without an answer', async () => {
    await renderApp({
      content: { items: [anItem({ title: 'Élément 1' })] },
      stats: statsAnswers.noAnswer(),
    });

    expect(today().queryByText(ALERT_TITLE)).toBeNull();
    expect(today().getByText('À lire')).toBeVisible();
  });

  test('The alert opens Réglages', async () => {
    const app = await renderApp({
      content: {},
      stats: statsAnswers.stats({ budget_reached: true }),
    });

    await press(budgetAlert());

    expect(app.pathname()).toBe('/settings');
    expect(headerTitles()).toContain('Réglages');
    expect(screen.getByTestId('settings-screen')).toBeVisible();
  });
});
