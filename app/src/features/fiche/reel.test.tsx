// The voice and the screen of a reel on its fiche (RG-106, RG-107, reel-voice design D15, D16,
// reel-images design D13): its sources above the cost, the sheet of its transcript and its screen,
// the waiting line of an analysis that listens or looks. On the app's real routes; the reels, their
// addresses, their transcripts and their screens are invented.
import { screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { act } from 'react';
import { AccessibilityInfo, Linking } from 'react-native';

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
const LISTENS_AND_LOOKS = "Hippo écoute la voix et lit l'écran, c'est un peu plus long.";
const LISTENS = "Hippo écoute aussi la voix, c'est un peu plus long.";
const LOOKS = "Hippo lit aussi l'écran, c'est un peu plus long.";
const HINTS = new RegExp(`^(${[LISTENS_AND_LOOKS, LISTENS, LOOKS].join('|')})$`);
const TRANSCRIPT =
  'Aujourd’hui, on répare une chaise. Il faut de la colle à bois et deux serre-joints. On laisse sécher une nuit.';

/** What is written on its screen, and what its pictures show, one sentence a line. */
const WRITTEN = 'Colle à bois\nSerrer 30 min\nSécher une nuit';
const SHOWN = 'Une chaise posée à l’envers.\nDeux serre-joints sur un pied.';
const READ_BOTH = "Lire la transcription et l'écran";
const READ_SCREEN = "Lire l'écran";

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
/** Heard, and its screen read, both in its fiche. */
const looked = (overrides: Partial<ReelSources> = {}) =>
  heard({
    screen: 'read',
    screen_in_fiche: true,
    screen_text: WRITTEN,
    screen_shown: SHOWN,
    ...overrides,
  });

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
        .slice(-9)
        .map((text) => textOf(text).replace(/\s/g, ' ')),
    ).toEqual([
      "Ouvrir l'original",
      READ_TRANSCRIPT,
      'Et maintenant ?',
      "J'ai lu",
      'Épingler',
      'Annoter',
      'Garder à lire',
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

  test('A reel read, heard and looked at shows three sources', async () => {
    await openFiche([aReel(looked(), { analysis_cost_micro_usd: 8_900 })]);

    expect(
      allTexts(screen.getByTestId('fiche-scroll'))
        .slice(-9)
        .map((text) => textOf(text).replace(/\s/g, ' ')),
    ).toEqual([
      "Ouvrir l'original",
      READ_BOTH,
      'Et maintenant ?',
      "J'ai lu",
      'Épingler',
      'Annoter',
      'Garder à lire',
      'Sources : légende, voix, écran',
      "Coût de l'analyse : 0,0089 $",
    ]);
    expect(fiche().getByLabelText('Sources : légende, voix, écran')).toBeVisible();
  });

  test('A cover is named as such', async () => {
    await openFiche([
      aReel(looked({ voice: 'no_video', in_fiche: false, transcript: null, screen: 'cover' })),
    ]);

    expect(
      fiche().getByText('Sources : légende, couverture · voix non écoutée (vidéo non disponible)'),
    ).toBeVisible();
  });

  test('A reel without speech names its screen', async () => {
    await openFiche([aReel(looked({ voice: 'no_speech', in_fiche: false, transcript: null }))]);

    expect(fiche().getByText('Sources : légende, écran · pas de voix dans ce reel')).toBeVisible();
  });

  test('A reel looked at without a voice says nothing of the voice', async () => {
    await openFiche([aReel(looked({ voice: null, in_fiche: false, transcript: null }))]);

    expect(fiche().getByText('Sources : légende, écran')).toBeVisible();
    expect(fiche().queryByText(/voix/i)).toBeNull();
  });

  test('A fiche older than its screen does not claim it', async () => {
    await openFiche([aReel(looked({ screen_in_fiche: false }))]);

    expect(fiche().getByText('Sources : légende, voix')).toBeVisible();
    expect(fiche().queryByText(/^Sources.*écran/)).toBeNull();
    expect(fiche().getByRole('button', { name: READ_BOTH })).toBeVisible();
  });

  test('A screen outcome the app does not know is still said', async () => {
    await openFiche([
      aReel(heard({ screen: 'glimpsed' as ReelSources['screen'], screen_in_fiche: true })),
    ]);

    expect(fiche().getByText('Sources : légende, voix · écran non lu')).toBeVisible();
  });

  test('A reel without caption nor voice names its screen alone', async () => {
    const alone = { caption: false, voice: null, in_fiche: false, transcript: null } as const;

    await openFiche([aReel(looked(alone))]);
    expect(fiche().getByText('Sources : écran')).toBeVisible();

    await openFiche([
      aReel(looked({ ...alone, screen: 'unavailable', screen_text: null, screen_shown: null })),
    ]);
    expect(fiche().getByText('Écran non lu (service indisponible)')).toBeVisible();
    expect(fiche().queryByText(/^Sources/)).toBeNull();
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

describe('The screen text of a reel can be read', () => {
  const WARNING_BOTH =
    'Écrit par une machine, à partir du son et des images : il peut contenir des erreurs.';
  const WARNING_SCREEN =
    'Écrit par une machine, à partir des images : il peut contenir des erreurs.';
  const sheet = () => screen.getByTestId('transcript-scroll');
  /** The texts of the sheet, read with plain spaces. */
  const sheetTexts = () => allTexts(sheet()).map((text) => textOf(text).replace(/\u00a0/g, ' '));
  const silent = { voice: 'no_speech', in_fiche: false, transcript: null } as const;

  test('The transcript and the screen open in one sheet', async () => {
    const reel = aReel(looked());
    const app = await openFiche([reel]);

    await press(fiche().getByRole('button', { name: READ_BOTH }));

    expect(app.pathname()).toBe(`/transcript/${reel.id}`);
    expect(headerTitles()).toContain('Transcription et écran');
    expect(sheetTexts()).toEqual([
      WARNING_BOTH,
      'Voix',
      TRANSCRIPT,
      "Lu à l'écran",
      WRITTEN,
      'Montré',
      SHOWN,
    ]);
    const parts = within(sheet());
    for (const title of ['Voix', "Lu à l'écran", 'Montré']) {
      expect(parts.getByRole('header', { name: title })).toBeVisible();
    }
    for (const text of [TRANSCRIPT, WRITTEN, SHOWN]) {
      expect(parts.getByText(text, { normalizer: (raw) => raw }).props.selectable).toBe(true);
    }
  });

  test('A reel without voice opens the screen alone', async () => {
    await openFiche([aReel(looked(silent))]);
    expect(fiche().queryByRole('button', { name: READ_BOTH })).toBeNull();
    expect(transcriptButton()).toBeNull();

    await press(fiche().getByRole('button', { name: READ_SCREEN }));

    expect(headerTitles()).toContain("Lu à l'écran");
    expect(sheetTexts()).toEqual([WARNING_SCREEN, "Lu à l'écran", WRITTEN, 'Montré', SHOWN]);
    expect(within(sheet()).queryByText('Voix')).toBeNull();
  });

  test('A part without text is not shown', async () => {
    await openFiche([aReel(looked({ screen_text: null }))]);

    await press(fiche().getByRole('button', { name: READ_BOTH }));

    expect(sheetTexts()).toEqual([WARNING_BOTH, 'Voix', TRANSCRIPT, 'Montré', SHOWN]);
    expect(within(sheet()).queryByText("Lu à l'écran")).toBeNull();
  });

  test('An address read on screen is not a link', async () => {
    const written = 'Install : https://depot.example/grivelle';
    const opened = jest.spyOn(Linking, 'openURL');
    await openFiche([aReel(looked({ ...silent, screen_text: written, screen_shown: null }))]);
    await press(fiche().getByRole('button', { name: READ_SCREEN }));

    const address = within(sheet()).getByText(written);
    await press(address);

    expect(opened).not.toHaveBeenCalled();
    expect(address.props.selectable).toBe(true);
    expect(address.props.onPress).toBeUndefined();
    expect(address.props.dataDetectorType).toBeUndefined();
  });

  test('The screen is read offline', async () => {
    await openFiche([aReel(looked(silent))], offline);

    await press(fiche().getByRole('button', { name: READ_SCREEN }));
    await settle();

    expect(sheetTexts()).toEqual(expect.arrayContaining([WRITTEN, SHOWN]));
  });

  test('A long screen text is drawn whole', async () => {
    const line = 'Étape suivante : poncer le pied au grain 120.\n';
    const long = line.repeat(450).slice(0, 20_000);
    await openFiche([aReel(looked({ ...silent, screen_text: long, screen_shown: null }))]);

    await press(fiche().getByRole('button', { name: READ_SCREEN }));

    const [warning, title, ...pieces] = allTexts(sheet());
    expect(textOf(warning ?? '').replace(/\u00a0/g, ' ')).toBe(WARNING_SCREEN);
    expect(textOf(title ?? '')).toBe("Lu à l'écran");
    expect(pieces.length).toBeGreaterThan(1);
    // Cut at the end of its lines: the line break that ends a piece is not drawn, nothing else is lost.
    expect(pieces.map(textOf).join('\n')).toBe(long);
    for (const piece of pieces) {
      expect(textOf(piece).length).toBeLessThanOrEqual(4_000);
      expect(piece.props.selectable).toBe(true);
    }
  });

  test('Reading the screen keeps the reading position', async () => {
    const reel = aReel(looked(), {
      read_status: 'in_progress',
      read_progress: 0.4,
      read_at: null,
      read_progress_at: '2026-12-01T08:00:00Z',
    });
    const app = await openFiche([reel], quiet);
    await layOutFiche({ templateBottom: 500 });

    await press(fiche().getByRole('button', { name: READ_BOTH }));
    await settle(5_000);
    await press(screen.getByRole('button', { name: 'OK' }));
    await settle(5_000);

    expect(app.pathname()).toBe(`/item/${reel.id}`);
    expect(ficheProgress()).toBe(40);
    expect(app.writes.requests).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
  });

  test('the sheet has no title of its own before the copy is read', async () => {
    const reel = aReel(looked(silent));
    await renderApp({ content: { items: [reel] } });

    act(() => router.push({ pathname: '/transcript/[id]', params: { id: reel.id } }));

    expect(screen.getByTestId('transcript-scroll')).toBeVisible();
    expect(headerTitles().at(-1)).toBe('');
    await settle();
    expect(headerTitles().at(-1)).toBe("Lu à l'écran");
  });

  test('A sheet opened for a reel without any text is not an empty sheet', async () => {
    const reel = aReel(voice({ voice: 'no_speech', screen: 'blank', screen_in_fiche: true }));
    await openFiche([reel]);
    for (const name of [READ_TRANSCRIPT, READ_BOTH, READ_SCREEN]) {
      expect(fiche().queryByRole('button', { name })).toBeNull();
    }

    await act(async () => router.push({ pathname: '/transcript/[id]', params: { id: reel.id } }));
    await settle();

    expect(allTexts(sheet()).map(textOf)).toEqual(["Cet élément n'est plus dans ta bibliothèque."]);
  });
});

describe('A copy synced before the update reads its reels without screen', () => {
  test('A copy synced before the update reads its reels without screen', async () => {
    // As the copy holds a reel a server stored before the screens: without their members.
    const older: Partial<ReelSources> = heard();
    delete older.screen;
    delete older.screen_in_fiche;
    delete older.screen_text;
    delete older.screen_shown;
    const reel = aReel(older as ReelSources);
    await openFiche([reel], offline);

    expect(fiche().getByText('Sources : légende, voix')).toBeVisible();
    expect(fiche().queryByText(/écran/)).toBeNull();
    await press(fiche().getByRole('button', { name: READ_TRANSCRIPT }));
    await settle();

    expect(headerTitles()).toContain('Transcription');
    expect(allTexts(screen.getByTestId('transcript-scroll')).map(textOf)).toEqual([
      HEADING,
      TRANSCRIPT,
    ]);
  });
});

describe('An analysis that listens says it takes longer', () => {
  const announcements = () => jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  const askAnalysis = async () => {
    await chooseFromMenu('Réanalyser maintenant');
    await pressAlertButton('Réanalyser');
  };

  /** Confirms an analysis of `item` and gives what the fiche says while it waits, then ends it. */
  const waitingLines = async (item: Item) => {
    const app = await openFiche([item], quiet);
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    const announced = announcements();
    announced.mockClear();

    await askAnalysis();
    expect(fiche().getByText(ANALYZING)).toBeVisible();
    const hint = fiche().queryByText(HINTS);
    const lines = { hint: hint === null ? null : textOf(hint), announced: announced.mock.calls };

    held.release(writeAnswers.ok(item));
    await settle();
    return lines;
  };

  test('A reel not listened to yet says it takes longer', async () => {
    const reel = aReel(null);
    const app = await openFiche([reel], quiet);
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    const announced = announcements();

    await askAnalysis();
    expect(fiche().getByText(ANALYZING)).toBeVisible();
    expect(fiche().getByText(LISTENS_AND_LOOKS)).toBeVisible();

    // A sync brings the voice, written before the analysis answers.
    await app.syncs({ items: [{ ...reel, reel_sources: heard({ in_fiche: false }) }] });
    await settle();
    expect(transcriptButton()).toBeVisible();
    expect(fiche().getByText(ANALYZING)).toBeVisible();
    // The line follows the item: only its screen is left to read.
    expect(fiche().getByText(LOOKS)).toBeVisible();

    held.release(writeAnswers.ok(reel));
    await settle();
    expect(fiche().queryByText(ANALYZING)).toBeNull();
    expect(fiche().queryByText(HINTS)).toBeNull();
    expect(announced.mock.calls).toEqual([[`${ANALYZING} ${LISTENS_AND_LOOKS}`]]);
  });

  test('A reel heard before the screen says it reads the screen', async () => {
    expect(await waitingLines(aReel(heard()))).toEqual({
      hint: LOOKS,
      announced: [[`${ANALYZING} ${LOOKS}`]],
    });
  });

  test('A reel whose voice is tried again says it listens', async () => {
    const reel = aReel(looked({ voice: 'unavailable', in_fiche: false, transcript: null }));

    expect(await waitingLines(reel)).toEqual({
      hint: LISTENS,
      announced: [[`${ANALYZING} ${LISTENS}`]],
    });
  });

  test('A reel already heard says nothing more', async () => {
    const voices = ['read', 'no_speech', 'no_video', 'too_long', 'too_large', null] as const;
    const screens = ['read', 'cover', 'blank', 'no_video', 'too_long', 'too_large'] as const;
    const items = [
      ...voices.map((outcome, index) =>
        aReel(voice({ voice: outcome, screen: screens[index], screen_in_fiche: true })),
      ),
      aReel(null, { title: 'Conférence Go', url: 'https://example.com/conference' }),
    ];

    for (const item of items) {
      expect(await waitingLines(item)).toEqual({ hint: null, announced: [[ANALYZING]] });
    }
  });
});
