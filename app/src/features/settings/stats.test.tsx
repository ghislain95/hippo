// The two tanks and the budget alert of Réglages (settings design D3, D4; bare-screens D5), on the
// app's real routes; the statistics answered by `FakeStats`, apart from the writes.
import { act, screen } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { statsAnswers, type StatsAnswer } from '@/testing/fakeStats';
import { phoneInUtc } from '@/testing/phoneInUtc';
import {
  inTab,
  press,
  renderApp,
  settle,
  styleOf,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const settings = () => within(screen.getByTestId('settings-screen'));

async function openSettings(): Promise<void> {
  await press(inTab('today').getByRole('button', { name: 'Réglages' }));
  await settle(100);
}

async function closeSettings(): Promise<void> {
  await press(screen.getByRole('button', { name: 'OK' }));
  await settle(100);
}

async function showSettings(stats: StatsAnswer, options: AppOptions = {}): Promise<App> {
  const app = await renderApp({ content: {}, stats, ...options });
  await openSettings();
  return app;
}

/** What VoiceOver reads as one: a tank, its number, what it counts and its level. */
const costTank = () => settings().getByLabelText(/^Coût du mois : /);
const nightTank = () => settings().getByLabelText(/^File de la nuit : /);

/** The level of the cost, as VoiceOver reads it. */
const costLevel = (): unknown => costTank().props.accessibilityValue;
const percent = (now: number) => ({ min: 0, max: 100, now });

const ALERT_TITLE = 'Budget du mois atteint';

describe('Réglages shows the nightly queue and the cost of the month', () => {
  test('Queue and cost are shown', async () => {
    await showSettings(
      statsAnswers.stats({ queue_size: 7, month_cost_usd: 1.2391, monthly_budget_usd: 5 }),
    );

    expect(within(costTank()).getByText('1,24 $')).toBeVisible();
    expect(within(costTank()).getByText('sur 5 $ ce mois-ci')).toBeVisible();
    expect(within(nightTank()).getByText('7')).toBeVisible();
    expect(within(nightTank()).getByText('à ranger cette nuit')).toBeVisible();
    expect(costTank().props.accessibilityLabel).toBe('Coût du mois : 1,24 $ sur 5 $');
    expect(costTank().props.accessibilityRole).toBe('progressbar');
    expect(costLevel()).toEqual(percent(25));
    expect(nightTank().props.accessibilityLabel).toBe('File de la nuit : 7 éléments');
    // It has no most: its level is not a share of anything.
    expect(nightTank().props.accessibilityValue).toBeUndefined();
    expect([costTank(), nightTank()].map(({ props }) => props.accessible)).toEqual([true, true]);
  });

  test('One item in the queue', async () => {
    await showSettings(statsAnswers.stats({ queue_size: 1 }));

    expect(nightTank().props.accessibilityLabel).toBe('File de la nuit : 1 élément');
  });

  test('The statistics are read at each opening', async () => {
    const app = await renderApp({ content: {} });
    expect(app.stats.requests).toHaveLength(1);

    await openSettings();
    expect(app.stats.requests).toHaveLength(2);
    await closeSettings();
    expect(app.stats.requests).toHaveLength(2);
    await openSettings();

    expect(app.stats.requests).toHaveLength(3);
    expect(app.stats.requests.map((r) => r.authorization)).toEqual(
      Array(3).fill(`Bearer ${TEST_TOKEN}`),
    );
  });

  test('A cost over the budget fills the gauge', async () => {
    await showSettings(statsAnswers.stats({ month_cost_usd: 5.02, monthly_budget_usd: 5 }));

    expect(settings().getByText('5,02 $')).toBeVisible();
    expect(settings().getByText('sur 5 $ ce mois-ci')).toBeVisible();
    expect(costLevel()).toEqual(percent(100));
  });

  test('the two tanks go one under the other at the accessibility text sizes', async () => {
    const window = Dimensions.get('window');
    const setFontScale = (fontScale: number) =>
      act(async () => Dimensions.set({ window: { ...window, fontScale } }));
    await showSettings(statsAnswers.stats());
    const direction = () => styleOf(settings().getByTestId('tanks')).flexDirection;

    await setFontScale(1.353);
    expect(direction()).toBe('row');
    await setFontScale(1.786);
    expect(direction()).toBeUndefined();

    await setFontScale(window.fontScale);
  });

  test('before the answer, the tanks are there and empty', async () => {
    await showSettings(statsAnswers.never());

    expect(costTank().props.accessibilityLabel).toBe('Coût du mois : en attente');
    expect(costLevel()).toBeUndefined();
    expect(nightTank().props.accessibilityLabel).toBe('File de la nuit : en attente');
    for (const tank of [costTank(), nightTank()]) {
      expect(within(tank).getByText('–')).toBeVisible();
    }
  });
});

describe('Without an answer, Réglages shows the last statistics of the session', () => {
  test('Offline after an answer shows it dated', async () => {
    const app = await showSettings(
      statsAnswers.stats({ queue_size: 7, month_cost_usd: 1.2391, monthly_budget_usd: 5 }),
    );
    await closeSettings();
    app.stats.answer = statsAnswers.noAnswer();
    await settle(12 * 60_000);

    await openSettings();

    expect(within(nightTank()).getByText('7')).toBeVisible();
    expect(within(costTank()).getByText('1,24 $')).toBeVisible();
    expect(settings().getByText('Chiffres lus il y a 12 min.')).toBeVisible();
  });

  test('Offline without an answer since launch', async () => {
    await showSettings(statsAnswers.noAnswer());

    expect(settings().getByText('Disponible avec le réseau')).toBeVisible();
    expect(settings().queryByText(/\$/)).toBeNull();
    expect(settings().queryByLabelText(/^Coût du mois/)).toBeNull();
  });

  test('A statistics request without answer is cancelled', async () => {
    const app = await showSettings(statsAnswers.never());
    expect(settings().queryByText('Disponible avec le réseau')).toBeNull();

    await settle(10_000);

    expect(app.stats.requests.every((r) => r.aborted)).toBe(true);
    expect(settings().getByText('Disponible avec le réseau')).toBeVisible();
  });

  test('a fresh answer says no age', async () => {
    await showSettings(statsAnswers.stats());

    expect(settings().queryByText(/^Chiffres lus/)).toBeNull();
  });
});

describe('Réglages alerts when the budget is reached', () => {
  test('The budget reached is alerted', async () => {
    await showSettings(statsAnswers.stats({ budget_reached: true }), {
      now: '2026-12-07T10:00:00+01:00',
    });

    const [first] = settings().getAllByRole('alert');
    expect(first).toHaveTextContent(ALERT_TITLE, { exact: false });
    expect(first).toHaveTextContent(
      "Plus aucune analyse jusqu'au 1er janvier. Les éléments restent dans la file.",
      { exact: false },
    );
    // The first thing of the screen, above the state of the copy.
    const order = settings()
      .getAllByText(new RegExp(`^(${ALERT_TITLE}|Tout est à jour)$`))
      .map((node) => node.props.children);
    expect(order).toEqual([ALERT_TITLE, 'Tout est à jour']);
  });

  test('No alert under the budget', async () => {
    await showSettings(statsAnswers.stats({ budget_reached: false }));

    expect(settings().queryByText(ALERT_TITLE)).toBeNull();
  });

  test('The next month follows Paris time', async () => {
    // On a phone in UTC: 31 January there, 1 February in Paris.
    phoneInUtc();
    await showSettings(statsAnswers.stats({ budget_reached: true }), {
      now: '2027-01-31T23:30:00Z',
    });

    expect(settings().getByText(/jusqu'au 1er mars/)).toBeVisible();
  });

  test('A budget of zero is alerted', async () => {
    await showSettings(
      statsAnswers.stats({ monthly_budget_usd: 0, month_cost_usd: 0, budget_reached: true }),
    );

    expect(settings().getByText(ALERT_TITLE)).toBeVisible();
    expect(costTank().props.accessibilityLabel).toBe('Coût du mois : 0,00 $ sur 0 $');
    expect(costLevel()).toEqual(percent(100));
  });
});
