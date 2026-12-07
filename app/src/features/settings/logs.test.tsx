// Réglages logs nothing (settings design D8, ADR-0027): no title, token, file path or statistic in
// anything printed, on success or failure.
import { screen } from 'expo-router/testing-library';

import { anItem } from '@/features/offline/__fixtures__/builders';
import { TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureConsole } from '@/testing/captureConsole';
import { exportAnswers } from '@/testing/fakeFileSystem';
import { statsAnswers } from '@/testing/fakeStats';
import { writeAnswers } from '@/testing/fakeWrites';
import { inTab, press, pressAlertButton, renderApp, settle } from '@/testing/renderApp';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('Réglages logs nothing', () => {
  test('Réglages logs no content', async () => {
    const printed = captureConsole();
    const app = await renderApp({
      content: {
        items: [anItem({ title: 'Tarte tatin', status: 'failed', last_error: 'too_long' })],
      },
      stats: statsAnswers.stats({ queue_size: 7, month_cost_usd: 1.2391, budget_reached: true }),
    });
    await press(inTab('today').getByRole('button', { name: 'Réglages' }));
    await settle(100);
    expect(screen.getByText('Tarte tatin')).toBeVisible();

    app.writes.answer(writeAnswers.problem(409, 'about:blank', 'This item cannot be queued again'));
    await press(screen.getByRole('button', { name: 'Relancer Tarte tatin' }));
    await settle();
    await pressAlertButton('OK');

    app.export.answer = exportAnswers.status(500);
    await press(screen.getByRole('button', { name: 'Exporter en Markdown' }));
    await pressAlertButton('Exporter');
    await settle();
    expect(app.export.downloads).toHaveLength(1);

    app.stats.answer = statsAnswers.problem(500);
    await press(screen.getByRole('button', { name: 'OK' }));
    await press(inTab('today').getByRole('button', { name: 'Réglages' }));
    await settle(100);

    const output = printed();
    expect(output).not.toMatch(/tatin/i);
    expect(output).not.toContain(TEST_TOKEN);
    expect(output).not.toContain('hippo-export');
    expect(output).not.toContain(TEST_SERVER_URL);
    expect(output).not.toContain('file://');
    expect(output).not.toContain('1.2391');
  });
});
