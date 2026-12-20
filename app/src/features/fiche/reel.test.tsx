// The voice of a reel on its fiche (RG-106, reel-voice design D15, D16): its sources above the cost,
// the sheet of its transcript, the waiting line of an analysis that listens. On the app's real
// routes; the reels, their addresses and their transcripts are invented.
import { screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { act } from 'react';
import { AccessibilityInfo } from 'react-native';

import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { anItem, lastPage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  allTexts,
  chooseFromMenu,
  ficheProgress,
  goBack,
  headerTitles,
  layOutFiche,
  press,
  pressAlertButton,
  renderApp,
  settle,
  textOf,
  within,
  type AppOptions,
} from '@/testing/renderApp';

import type { ReelSources } from './sources';

const READ_TRANSCRIPT = 'Lire la transcription';
const HEADING = 'Transcription automatique, elle peut contenir des erreurs.';
const ANALYZING = 'Analyse en cours…';
const LISTENS = "Hippo écoute aussi la voix, c'est un peu plus long.";
const TRANSCRIPT =
  'Aujourd’hui, on répare une chaise. Il faut de la colle à bois et deux serre-joints. On laisse sécher une nuit.';

const fiche = () => within(screen.getByTestId('fiche-scroll'));
const transcriptButton = () => fiche().queryByRole('button', { name: READ_TRANSCRIPT });

const voice = (overrides: Partial<ReelSources> = {}): ReelSources => ({
  caption: true,
  voice: 'unavailable',
  in_fiche: false,
  transcript: null,
  screen: null,
  screen_in_fiche: false,
  screen_text: null,
  screen_shown: null,
  ...overrides,
});
const heard = (overrides: Partial<ReelSources> = {}) =>
  voice({ voice: 'read', in_fiche: true, transcript: TRANSCRIPT, ...overrides });

/** A read reel with a fiche: opening it records nothing. */
const aReel = (sources: ReelSources | null, overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), {
    title: 'Réparer une chaise',
    url: 'https://www.instagram.com/reel/FICTIF00001/',
    site_name: 'Instagram',
    read_status: 'read',
    read_progress: 1,
    read_at: '2026-11-25T08:00:00Z',
    reel_sources: sources,
    ...overrides,
  });

const offline: Pick<AppOptions, 'server' | 'writes'> = {
  server: (server) => {
    server.fallback = () => answers.noAnswer();
  },
  writes: (writes) => {
    writes.networkOff = true;
  },
};

/** The server has nothing new and accepts every write. */
const quiet: Pick<AppOptions, 'server' | 'writes'> = {
  server: (server) => {
    server.fallback = () => answers.page(lastPage({}, 'T2'));
  },
  writes: (writes) => {
    writes.fallback = () => writeAnswers.ok({});
  },
};

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('The fiche of a reel says what it was written from', () => {
  test('A reel read and heard shows both sources', async () => {
    await openFiche([aReel(heard(), { analysis_cost_micro_usd: 5_300 })]);

    expect(fiche().getByText('Sources : légende, voix')).toBeVisible();
    expect(
      allTexts(screen.getByTestId('fiche-scroll'))
        .slice(-4)
        .map((text) => textOf(text).replace(/\s/g, ' ')),
    ).toEqual([
      "Ouvrir l'original",
      READ_TRANSCRIPT,
      'Sources : légende, voix',
      "Coût de l'analyse : 0,0053 $",
    ]);
    // Read by VoiceOver with plain spaces, as the cost.
    expect(fiche().getByLabelText('Sources : légende, voix')).toBeVisible();
  });

  test('A reel without caption names its voice alone', async () => {
    await openFiche([aReel(heard({ caption: false }))]);
    expect(fiche().getByText('Sources : voix')).toBeVisible();
    expect(fiche().queryByText(/légende/i)).toBeNull();

    await openFiche([aReel(voice({ caption: false }))]);
    expect(fiche().getByText('Voix non écoutée (service indisponible)')).toBeVisible();
    expect(fiche().queryByText(/légende/i)).toBeNull();
  });

  test('A fiche older than its voice does not claim it', async () => {
    await openFiche([aReel(heard({ in_fiche: false }))]);

    expect(fiche().getByText('Sources : légende')).toBeVisible();
    expect(fiche().queryByText(/voix/i)).toBeNull();
    expect(transcriptButton()).toBeVisible();
  });

  test('An outcome the app does not know is still said', async () => {
    await openFiche([aReel(voice({ voice: 'whispered' as ReelSources['voice'] }))]);

    expect(fiche().getByText('Sources : légende · voix non écoutée')).toBeVisible();
  });

  test('An item without sources shows no line', async () => {
    const page = anAnalysedItem(genericExample(), { title: 'Conférence Go', reel_sources: null });
    // As a server without voices answers it: the member itself is missing.
    const older: Partial<Item> = aReel(null);
    delete older.reel_sources;

    for (const item of [page, older as Item]) {
      await openFiche([item]);
      expect(fiche().getByRole('header', { name: item.title })).toBeVisible();
      expect(fiche().queryByText(/^Sources/)).toBeNull();
      expect(transcriptButton()).toBeNull();
    }
  });

  test('a reel without fiche names no source, and still offers what was heard', async () => {
    const reel = aReel(heard({ in_fiche: false }), {
      fiche: undefined,
      status: 'failed',
      last_error: 'too_long',
    });
    await openFiche([reel]);

    expect(fiche().getByText('Analyse en échec')).toBeVisible();
    expect(fiche().queryByText(/^Sources/)).toBeNull();
    expect(transcriptButton()).toBeVisible();
  });
});

describe('The transcript of a reel can be read', () => {
  test('The transcript opens in its sheet', async () => {
    const reel = aReel(heard());
    const app = await openFiche([reel]);

    await press(fiche().getByRole('button', { name: READ_TRANSCRIPT }));

    expect(app.pathname()).toBe(`/transcript/${reel.id}`);
    expect(headerTitles()).toContain('Transcription');
    const sheet = screen.getByTestId('transcript-scroll');
    expect(allTexts(sheet).map(textOf)).toEqual([HEADING, TRANSCRIPT]);
    expect(within(sheet).getByText(TRANSCRIPT).props.selectable).toBe(true);
  });

  test('A long transcript is drawn whole', async () => {
    const sentence = 'On encolle le pied de la chaise, puis on serre. ';
    const long = sentence.repeat(420).slice(0, 20_000);
    await openFiche([aReel(heard({ transcript: long }))]);

    await press(fiche().getByRole('button', { name: READ_TRANSCRIPT }));

    const [heading, ...pieces] = allTexts(screen.getByTestId('transcript-scroll'));
    expect(textOf(heading ?? '')).toBe(HEADING);
    expect(pieces.map(textOf).join('')).toBe(long);
    expect(pieces.length).toBeGreaterThan(1);
    for (const piece of pieces) {
      expect(textOf(piece).length).toBeLessThanOrEqual(4_000);
      expect(piece.props.selectable).toBe(true);
    }
  });

  test('a transcript cut between two lines shows no blank line there', async () => {
    const line = `${'On serre. '.repeat(390)}Fin.`;
    await openFiche([aReel(heard({ transcript: `${line}\n${line}\n\n${line}\n` }))]);

    await press(fiche().getByRole('button', { name: READ_TRANSCRIPT }));

    // The end of a text ends its line: iOS would draw one more for a last line break.
    const [, ...pieces] = allTexts(screen.getByTestId('transcript-scroll')).map(textOf);
    expect(pieces).toEqual([line, `${line}\n`, `${line}\n`]);
  });

  test('OK closes the transcript', async () => {
    const reel = aReel(heard());
    const app = await openFiche([reel]);
    await press(fiche().getByRole('button', { name: READ_TRANSCRIPT }));

    await press(screen.getByRole('button', { name: 'OK' }));

    expect(app.pathname()).toBe(`/item/${reel.id}`);
    expect(screen.queryByTestId('transcript-scroll')).toBeNull();
  });

  test('The transcript is read offline', async () => {
    await openFiche([aReel(heard())], offline);

    await press(fiche().getByRole('button', { name: READ_TRANSCRIPT }));
    await settle();

    expect(screen.getByText(TRANSCRIPT)).toBeVisible();
  });

  test('A reel without transcript offers none', async () => {
    for (const outcome of ['no_speech', 'unavailable'] as const) {
      await openFiche([aReel(voice({ voice: outcome }))]);
      expect(fiche().getByText(/^Sources/)).toBeVisible();
      expect(transcriptButton()).toBeNull();
    }
  });

  test('Reading the transcript keeps the reading position', async () => {
    const reel = aReel(heard(), {
      read_status: 'in_progress',
      read_progress: 0.4,
      read_at: null,
      read_progress_at: '2026-12-01T08:00:00Z',
    });
    const app = await openFiche([reel], quiet);
    // Its end shows without scrolling: leaving the fiche would record that it is read.
    await layOutFiche({ templateBottom: 500 });

    await press(fiche().getByRole('button', { name: READ_TRANSCRIPT }));
    await settle(5_000);
    await goBack();
    await settle(5_000);

    expect(app.pathname()).toBe(`/item/${reel.id}`);
    expect(ficheProgress()).toBe(40);
    expect(app.writes.requests).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
  });

  test('A transcript opened for an item that is gone says so', async () => {
    const missing = anItem().id;
    await renderApp({ content: { items: [aReel(heard())] } });

    await act(async () => router.push({ pathname: '/transcript/[id]', params: { id: missing } }));
    await settle();

    const sheet = within(screen.getByTestId('transcript-scroll'));
    expect(sheet.getByText("Cet élément n'est plus dans ta bibliothèque.")).toBeVisible();
    expect(sheet.queryByText(HEADING)).toBeNull();
  });

  test('A transcript opened for a reel that has none is not an empty sheet', async () => {
    const reel = aReel(voice());
    await renderApp({ content: { items: [reel] } });

    await act(async () => router.push({ pathname: '/transcript/[id]', params: { id: reel.id } }));
    await settle();

    const sheet = screen.getByTestId('transcript-scroll');
    expect(allTexts(sheet).map(textOf)).toEqual(["Cet élément n'est plus dans ta bibliothèque."]);
  });
});

describe('An analysis that listens says it takes longer', () => {
  const announcements = () => jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  const askAnalysis = async () => {
    await chooseFromMenu('Réanalyser maintenant');
    await pressAlertButton('Réanalyser');
  };

  test('A reel not listened to yet says it takes longer', async () => {
    const reel = aReel(null);
    const app = await openFiche([reel], quiet);
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    const announced = announcements();

    await askAnalysis();
    expect(fiche().getByText(ANALYZING)).toBeVisible();
    expect(fiche().getByText(LISTENS)).toBeVisible();

    // A sync brings the voice, written before the analysis answers.
    await app.syncs({ items: [{ ...reel, reel_sources: heard({ in_fiche: false }) }] });
    await settle();
    expect(transcriptButton()).toBeVisible();
    expect(fiche().getByText(ANALYZING)).toBeVisible();

    held.release(writeAnswers.ok(reel));
    await settle();
    expect(fiche().queryByText(ANALYZING)).toBeNull();
    expect(fiche().queryByText(LISTENS)).toBeNull();
    expect(announced.mock.calls).toEqual([[`${ANALYZING} ${LISTENS}`]]);
  });

  test('A reel already heard says nothing more', async () => {
    const outcomes = ['read', 'no_speech', 'no_video', 'too_long', 'too_large'] as const;
    const items = [
      ...outcomes.map((outcome) => aReel(voice({ voice: outcome }))),
      aReel(null, { title: 'Conférence Go', url: 'https://example.com/conference' }),
    ];

    for (const item of items) {
      const app = await openFiche([item], quiet);
      const held = app.writes.hold();
      app.writes.answer(held.answer);
      const announced = announcements();
      announced.mockClear();

      await askAnalysis();
      expect(fiche().getByText(ANALYZING)).toBeVisible();
      expect(fiche().queryByText(LISTENS)).toBeNull();
      expect(announced.mock.calls).toEqual([[ANALYZING]]);

      held.release(writeAnswers.ok(item));
      await settle();
    }
  });
});
