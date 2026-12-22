// What the fiche of a reel says of its sources, and the reels whose analysis listens or looks
// (RG-106, RG-107, reel-voice design D15, D16, reel-images design D13). Fictitious addresses only: the repository is public.
import { reelSourcesOf, sourcesText, waitingHint, type ReelSources } from './sources';
import { plainSpaces } from './texts';

const sources = (overrides: Partial<ReelSources> = {}): ReelSources => ({
  caption: true,
  voice: 'read',
  in_fiche: false,
  transcript: null,
  screen: null,
  screen_in_fiche: false,
  screen_text: null,
  screen_shown: null,
  ...overrides,
});

/** Sources as an item stored by a server before the screens has them: without their members. */
const withoutScreen = (reelSources: ReelSources): ReelSources => {
  const older: Partial<ReelSources> = { ...reelSources };
  delete older.screen;
  delete older.screen_in_fiche;
  delete older.screen_text;
  delete older.screen_shown;
  return older as ReelSources;
};

/** The line of the sources, read as the fiche reads them, with plain spaces. */
const line = (overrides: Partial<ReelSources>) => {
  const reelSources = reelSourcesOf({ reel_sources: sources(overrides) });
  const text = reelSources === null ? null : sourcesText(reelSources);
  return text === null ? null : plainSpaces(text);
};

describe('The fiche of a reel says what it was written from', () => {
  test('A missing voice says why', () => {
    const outcomes = [
      'no_speech',
      'no_video',
      'too_long',
      'too_large',
      'unreadable',
      'unavailable',
      'budget',
    ] as const;

    expect(outcomes.map((voice) => line({ voice }))).toEqual([
      'Sources : légende · pas de voix dans ce reel',
      'Sources : légende · voix non écoutée (vidéo non disponible)',
      'Sources : légende · voix non écoutée (plus de 5 minutes)',
      'Sources : légende · voix non écoutée (vidéo trop lourde)',
      'Sources : légende · voix non écoutée (son illisible)',
      'Sources : légende · voix non écoutée (service indisponible)',
      'Sources : légende · voix non écoutée (budget du mois atteint)',
    ]);
  });

  test('without caption, the reason stands alone', () => {
    expect(line({ caption: false, voice: 'no_speech' })).toBe('Pas de voix dans ce reel');
    expect(line({ caption: false, voice: 'too_long' })).toBe(
      'Voix non écoutée (plus de 5 minutes)',
    );
    expect(line({ caption: false, voice: 'newer' as ReelSources['voice'] })).toBe(
      'Voix non écoutée',
    );
  });

  test('a fiche written from neither the caption nor the voice names no source', () => {
    expect(line({ caption: false, voice: 'read', in_fiche: false })).toBeNull();
  });

  test('an outcome named as a member of every object is not known either', () => {
    expect(line({ voice: 'constructor' as ReelSources['voice'] })).toBe(
      'Sources : légende · voix non écoutée',
    );
    expect(line({ screen: 'constructor' as ReelSources['screen'], in_fiche: true })).toBe(
      'Sources : légende, voix · écran non lu',
    );
  });
});

describe('The fiche of a reel says what its screen gave', () => {
  /** A reel heard and in its fiche, by default looked at and in its fiche too. */
  const looked = (overrides: Partial<ReelSources>) =>
    line({ in_fiche: true, screen: 'read', screen_in_fiche: true, ...overrides });

  test('A reel read, heard and looked at shows three sources', () => {
    expect(looked({})).toBe('Sources : légende, voix, écran');
  });

  test('A missing screen says why', () => {
    const outcomes = [
      'blank',
      'no_video',
      'too_long',
      'too_large',
      'unreadable',
      'unavailable',
      'budget',
    ] as const;

    expect(outcomes.map((screen) => looked({ screen }))).toEqual([
      "Sources : légende, voix · rien à lire à l'écran",
      'Sources : légende, voix · écran non lu (vidéo non disponible)',
      'Sources : légende, voix · écran non lu (plus de 5 minutes)',
      'Sources : légende, voix · écran non lu (vidéo trop lourde)',
      'Sources : légende, voix · écran non lu (vidéo illisible)',
      'Sources : légende, voix · écran non lu (service indisponible)',
      'Sources : légende, voix · écran non lu (budget du mois atteint)',
    ]);
  });

  test('a missing screen says why even when its fiche had it: an outcome is never in a fiche', () => {
    expect(looked({ screen: 'budget', screen_in_fiche: false })).toBe(
      'Sources : légende, voix · écran non lu (budget du mois atteint)',
    );
  });

  test('A cover is named as such', () => {
    expect(looked({ voice: 'no_video', in_fiche: false, screen: 'cover' })).toBe(
      'Sources : légende, couverture · voix non écoutée (vidéo non disponible)',
    );
  });

  test('A reel without speech names its screen', () => {
    expect(looked({ voice: 'no_speech', in_fiche: false })).toBe(
      'Sources : légende, écran · pas de voix dans ce reel',
    );
  });

  test('A reel looked at without a voice says nothing of the voice', () => {
    expect(looked({ voice: null, in_fiche: false })).toBe('Sources : légende, écran');
    expect(line({ voice: null })).toBe('Sources : légende');
  });

  test('A fiche older than its screen does not claim it', () => {
    expect(looked({ screen_in_fiche: false })).toBe('Sources : légende, voix');
    expect(looked({ screen: 'cover', screen_in_fiche: false })).toBe('Sources : légende, voix');
  });

  test('A screen outcome the app does not know is still said', () => {
    expect(looked({ screen: 'glimpsed' as ReelSources['screen'] })).toBe(
      'Sources : légende, voix · écran non lu',
    );
  });

  test('A reel without caption nor voice names its screen alone', () => {
    const alone = (overrides: Partial<ReelSources>) =>
      looked({ caption: false, voice: null, in_fiche: false, ...overrides });

    expect(alone({})).toBe('Sources : écran');
    expect(alone({ screen: 'unavailable' })).toBe('Écran non lu (service indisponible)');
    expect(alone({ screen: 'blank' })).toBe("Rien à lire à l'écran");
  });

  test('without any source read, both reasons follow each other', () => {
    expect(
      looked({ caption: false, voice: 'unavailable', in_fiche: false, screen: 'budget' }),
    ).toBe('Voix non écoutée (service indisponible) · écran non lu (budget du mois atteint)');
  });

  test('a fiche written from nothing that was read names no source', () => {
    expect(
      looked({ caption: false, voice: null, in_fiche: false, screen_in_fiche: false }),
    ).toBeNull();
    expect(line({ caption: false, voice: null })).toBeNull();
  });
});

describe('An analysis that listens says it takes longer', () => {
  const reel = 'https://www.instagram.com/reel/FICTIF00001/';
  const BOTH = "Hippo écoute la voix et lit l'écran, c'est un peu plus long.";
  const LISTENS = "Hippo écoute aussi la voix, c'est un peu plus long.";
  const LOOKS = "Hippo lit aussi l'écran, c'est un peu plus long.";
  const hint = (url: string | null, reelSources: ReelSources | null = null) =>
    waitingHint({ url, is_private: false, reel_sources: reelSources });

  test.each([
    [reel, BOTH],
    ['https://instagram.com/reels/FICTIF00001?igsh=abc', BOTH],
    ['https://m.instagram.com/atelier.fictif/reel/FICTIF00001/#x', BOTH],
    ['https://www.instagram.com/p/FICTIF00001/', BOTH],
    ['https://www.instagram.com/atelier.fictif/', null],
    ['https://www.instagram.com/reels/audio/123456789012/', null],
    ['https://www.instagram.com/share/reel/FICTIF00001/', null],
    ['https://example.com/reel/FICTIF00001/', null],
    ['https://example.com/?u=https://www.instagram.com/reel/FICTIF00001/', null],
    [null, null],
  ])('%s: %s', (url, expected) => {
    expect(hint(url)).toBe(expected);
  });

  test('A reel heard before the screen says it reads the screen', () => {
    expect(hint(reel, sources({ voice: 'read', screen: null }))).toBe(LOOKS);
  });

  test('A reel whose voice is tried again says it listens', () => {
    expect(hint(reel, sources({ voice: 'unavailable', screen: 'read' }))).toBe(LISTENS);
  });

  test('a voice or a screen that may be tried again is, a final outcome is not', () => {
    const voices = ['read', 'no_speech', 'no_video', 'too_long', 'too_large', null, 'newer'];
    const screens = ['read', 'cover', 'blank', 'no_video', 'too_long', 'too_large', 'newer'];
    const again = ['unreadable', 'unavailable', 'budget'];
    const of = (voice: string | null, screen: string | null) =>
      hint(
        reel,
        sources({
          voice: voice as ReelSources['voice'],
          screen: screen as ReelSources['screen'],
        }),
      );

    // A reel already heard and looked at says nothing more.
    expect(voices.flatMap((voice) => screens.map((screen) => of(voice, screen)))).toEqual(
      voices.flatMap(() => screens.map(() => null)),
    );
    for (const outcome of again) {
      expect(of(outcome, 'read')).toBe(LISTENS);
      expect(of('read', outcome)).toBe(LOOKS);
      expect(of(outcome, outcome)).toBe(BOTH);
      expect(of(outcome, null)).toBe(BOTH);
      expect(of(null, outcome)).toBe(LOOKS);
    }
  });

  test('a reel looked at by a server without transcription key is never listened to', () => {
    expect(hint(reel, sources({ voice: null, screen: 'read' }))).toBeNull();
    expect(hint(reel, sources({ voice: null, screen: null }))).toBe(LOOKS);
  });

  test('a reel of a copy synced before the screens is still to be looked at', () => {
    expect(hint(reel, withoutScreen(sources({ voice: 'read' })))).toBe(LOOKS);
  });

  test('a private reel is never listened to nor looked at', () => {
    expect(waitingHint({ url: reel, is_private: true, reel_sources: null })).toBeNull();
  });

  test('a reel answered by a server without voices is one not listened to yet', () => {
    expect(waitingHint({ url: reel, is_private: false })).toBe(BOTH);
  });
});

describe('A copy synced before the update reads its reels without screen', () => {
  test('the screen members it lacks are read as null', () => {
    const older = withoutScreen(sources({ voice: 'read', in_fiche: true, transcript: 'Bonjour.' }));

    const read = reelSourcesOf({ reel_sources: older });

    expect(read).toEqual(sources({ voice: 'read', in_fiche: true, transcript: 'Bonjour.' }));
    expect(plainSpaces(sourcesText(read ?? sources()) ?? '')).toBe('Sources : légende, voix');
  });

  test('an item without sources has none', () => {
    expect(reelSourcesOf({ reel_sources: null })).toBeNull();
    expect(reelSourcesOf({})).toBeNull();
  });
});
