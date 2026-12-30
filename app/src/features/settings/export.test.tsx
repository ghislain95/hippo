// « Export » in Réglages (settings design D6): a confirmation, the native download of
// GET /api/export into the caches, the share sheet, and no archive left (RG-91, RG-92). The file
// system, its download and the share sheet are fakes (`renderApp`).
import { screen } from 'expo-router/testing-library';

import { answers, TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { exportAnswers } from '@/testing/fakeFileSystem';
import { statsAnswers } from '@/testing/fakeStats';
import { aZip } from '@/testing/zipBytes';
import {
  alertsShown,
  closeShareSheet,
  inTab,
  press,
  pressAlertButton,
  renderApp,
  settle,
  shareSheetsShown,
  styleOf,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import { symbolsOf, waitIn } from './__fixtures__/settings';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

async function openSettings(): Promise<void> {
  await press(inTab('today').getByRole('button', { name: 'Réglages' }));
  await settle(100);
}

async function showSettings(options: AppOptions = {}): Promise<App> {
  const app = await renderApp({ content: {}, ...options });
  await openSettings();
  return app;
}

const exportButton = () => screen.getByRole('button', { name: 'Exporter en Markdown' });
const exportRow = () => within(screen.getByTestId('export-row'));

async function confirmExport(): Promise<void> {
  await press(exportButton());
  await pressAlertButton('Exporter');
  await settle();
}

const ARCHIVE = 'hippo-export-2026-12-07.zip';
const CONFIRMATION = {
  title: 'Exporter toutes les fiches ?',
  message:
    "L'archive contient aussi les éléments privés. Si tu l'enregistres dans iCloud Drive, elle quitte le NAS.",
};

describe('The export asks first, then shares the archive', () => {
  test('The export asks for a confirmation', async () => {
    const app = await showSettings();

    await press(exportButton());

    const alert = alertsShown().at(-1);
    expect(alert).toEqual(expect.objectContaining(CONFIRMATION));
    expect(alert?.buttons.map((b) => [b.text, b.style])).toEqual([
      ['Annuler', 'cancel'],
      ['Exporter', 'default'],
    ]);
    expect(app.export.downloads).toEqual([]);
  });

  test('Cancelling sends nothing', async () => {
    const app = await showSettings();

    await press(exportButton());
    await pressAlertButton('Annuler');
    await settle();

    expect(app.export.downloads).toEqual([]);
    expect(shareSheetsShown()).toEqual([]);
    expect(exportButton()).toBeEnabled();
  });

  test('The archive is downloaded then shared', async () => {
    const app = await showSettings();
    app.export.answer = exportAnswers.zip(ARCHIVE);

    await confirmExport();

    expect(app.export.downloads).toEqual([
      {
        url: `${TEST_SERVER_URL}/api/export`,
        headers: { Authorization: `Bearer ${TEST_TOKEN}` },
        destination: 'file:///cache/export/',
        idempotent: true,
        aborted: false,
      },
    ]);
    expect(shareSheetsShown()).toEqual([{ url: `file:///cache/export/${ARCHIVE}` }]);
  });

  test('The download shows its progress', async () => {
    const app = await showSettings();
    app.export.answer = exportAnswers.held();
    await confirmExport();
    const alerts = alertsShown().length;

    app.export.progress(2_400_000);
    await settle(50);

    expect(exportRow().getByText("Préparation de l'archive… 2,4 Mo")).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Exporter en Markdown' })).toBeNull();
    for (const button of exportRow().queryAllByRole('button')) {
      expect(button).toBeDisabled();
      await press(button);
    }
    expect(alertsShown()).toHaveLength(alerts);
    expect(app.export.downloads).toHaveLength(1);

    app.export.release(exportAnswers.zip(ARCHIVE));
    await settle();
    await closeShareSheet();
    expect(exportButton()).toBeEnabled();
  });
});

describe('The icon of the export', () => {
  test('The wheel of the export takes the place of the icon', async () => {
    const app = await showSettings();
    app.export.answer = exportAnswers.held();
    const symbols = () => symbolsOf(screen.getByTestId('export-row'));
    const wheel = () => exportRow().queryByTestId('action-wait');
    const width = () => styleOf(exportRow().getByTestId('action-icon')).width;
    const seen = () => styleOf(exportRow().getByTestId('action-symbol')).opacity;
    expect(symbols()).toEqual(['square.and.arrow.up']);
    expect([seen(), wheel()]).toEqual([1, null]);
    const place = width();
    expect(place).toEqual(expect.any(Number));

    await confirmExport();
    // It fades out under the wheel.
    expect(seen()).toBe(0);
    expect(wheel()).toBeOnTheScreen();
    expect(waitIn(exportRow())).toBeOnTheScreen();
    expect(width()).toBe(place);

    app.export.release(exportAnswers.zip(ARCHIVE));
    await settle();
    await closeShareSheet();
    expect([seen(), wheel()]).toEqual([1, null]);
    expect(width()).toBe(place);
  });
});

describe('An archive is shared only if it is complete', () => {
  test('A truncated archive is not shared', async () => {
    const app = await showSettings();
    app.export.answer = exportAnswers.truncated(ARCHIVE);

    await confirmExport();

    expect(alertsShown().at(-1)?.title).toBe("L'export n'a pas abouti.");
    expect(shareSheetsShown()).toEqual([]);
    expect(app.export.cacheFiles()).toEqual([]);
  });

  test('An archive of no item is complete', async () => {
    const app = await showSettings();
    app.export.answer = exportAnswers.zip(ARCHIVE, [], aZip({ entries: [] }));

    await confirmExport();

    expect(shareSheetsShown()).toEqual([{ url: `file:///cache/export/${ARCHIVE}` }]);
    expect(alertsShown().map((a) => a.title)).not.toContain("L'export n'a pas abouti.");
  });
});

describe('The app keeps no copy of the archive', () => {
  test('The archive is deleted after the share sheet', async () => {
    const app = await showSettings();
    app.export.answer = exportAnswers.zip(ARCHIVE);
    await confirmExport();
    expect(app.export.cacheFiles()).toEqual([`export/${ARCHIVE}`]);

    await closeShareSheet(true);

    expect(app.export.cacheFiles()).toEqual([]);
  });

  test('a dismissed share sheet leaves no file either', async () => {
    const app = await showSettings();
    app.export.answer = exportAnswers.zip(ARCHIVE);
    await confirmExport();

    await closeShareSheet(false);

    expect(app.export.cacheFiles()).toEqual([]);
    expect(alertsShown().map((a) => a.title)).not.toContain("L'export n'a pas abouti.");
  });

  test('A leftover archive is deleted at launch', async () => {
    const app = await renderApp({
      content: {},
      cacheFiles: [`export/${ARCHIVE}`, 'other/kept.bin'],
    });

    expect(app.export.cacheFiles()).toEqual(['other/kept.bin']);
  });

  test('closing Réglages during the download stops it and leaves nothing', async () => {
    const app = await showSettings();
    app.export.answer = exportAnswers.held();
    await confirmExport();

    await press(screen.getByRole('button', { name: 'OK' }));
    await settle();

    expect(app.export.downloads[0]?.aborted).toBe(true);
    expect(app.export.cacheFiles()).toEqual([]);
    expect(shareSheetsShown()).toEqual([]);
    expect(alertsShown().map((a) => a.title)).not.toContain("L'export n'a pas abouti.");
  });
});

describe('A failed export is said and leaves nothing', () => {
  test('A failed download is said', async () => {
    const app = await showSettings();
    app.export.answer = exportAnswers.status(500);

    await confirmExport();

    const alert = alertsShown().at(-1);
    expect(alert?.title).toBe("L'export n'a pas abouti.");
    expect(alert?.buttons.map((b) => b.text)).toContain('Réessayer');
    expect(shareSheetsShown()).toEqual([]);
    expect(app.export.cacheFiles()).toEqual([]);

    await pressAlertButton('Réessayer');

    expect(alertsShown().at(-1)).toEqual(expect.objectContaining(CONFIRMATION));
    expect(app.export.downloads).toHaveLength(1);
  });

  test('a broken connection is a failed export', async () => {
    const app = await showSettings();
    app.export.answer = exportAnswers.broken();

    await confirmExport();

    expect(alertsShown().at(-1)?.title).toBe("L'export n'a pas abouti.");
    expect(shareSheetsShown()).toEqual([]);
    expect(app.export.cacheFiles()).toEqual([]);
  });

  test('Offline, the export is disabled', async () => {
    const app = await showSettings({
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
      stats: statsAnswers.noAnswer(),
    });

    expect(exportButton()).toBeDisabled();
    expect(exportButton().props.accessibilityHint).toBe('Disponible avec le réseau');
    expect(exportRow().getByText('Disponible avec le réseau')).toBeVisible();
    await press(exportButton());
    expect(alertsShown()).toEqual([]);
    expect(app.export.downloads).toEqual([]);
  });
});
