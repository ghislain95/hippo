// What the fiche of a reel says of its sources, and the reels whose analysis listens (RG-106,
// reel-voice design D15, D16). Fictitious addresses only: the repository is public.
import { listensToVoice, sourcesText, type ReelSources } from './sources';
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

const line = (overrides: Partial<ReelSources>) => {
  const text = sourcesText(sources(overrides));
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

  test('a voice never listened to, by a server without transcription key, reads as not heard', () => {
    expect(line({ voice: null })).toBe('Sources : légende · voix non écoutée');
    expect(
      listensToVoice({
        url: 'https://www.instagram.com/reel/FICTIF00001/',
        is_private: false,
        reel_sources: sources({ voice: null }),
      }),
    ).toBe(false);
  });

  test('an outcome named as a member of every object is not known either', () => {
    expect(line({ voice: 'constructor' as ReelSources['voice'] })).toBe(
      'Sources : légende · voix non écoutée',
    );
  });
});

describe('An analysis that listens says it takes longer', () => {
  const reel = 'https://www.instagram.com/reel/FICTIF00001/';
  const listens = (url: string | null, reelSources: ReelSources | null = null) =>
    listensToVoice({ url, is_private: false, reel_sources: reelSources });

  test.each([
    [reel, true],
    ['https://instagram.com/reels/FICTIF00001?igsh=abc', true],
    ['https://m.instagram.com/atelier.fictif/reel/FICTIF00001/#x', true],
    ['https://www.instagram.com/p/FICTIF00001/', true],
    ['https://www.instagram.com/atelier.fictif/', false],
    ['https://www.instagram.com/reels/audio/123456789012/', false],
    ['https://www.instagram.com/share/reel/FICTIF00001/', false],
    ['https://example.com/reel/FICTIF00001/', false],
    ['https://example.com/?u=https://www.instagram.com/reel/FICTIF00001/', false],
    [null, false],
  ])('%s: %s', (url, expected) => {
    expect(listens(url)).toBe(expected);
  });

  test('a voice that may be tried again is listened to, a final outcome is not', () => {
    const again = (voice: string) =>
      listens(reel, sources({ voice: voice as ReelSources['voice'] }));

    expect(['unreadable', 'unavailable', 'budget'].map(again)).toEqual([true, true, true]);
    expect(['read', 'no_speech', 'no_video', 'too_long', 'too_large', 'newer'].map(again)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  test('a private reel is never listened to', () => {
    expect(listensToVoice({ url: reel, is_private: true, reel_sources: null })).toBe(false);
  });

  test('a reel answered by a server without voices is one not listened to yet', () => {
    expect(listensToVoice({ url: reel, is_private: false })).toBe(true);
  });
});
