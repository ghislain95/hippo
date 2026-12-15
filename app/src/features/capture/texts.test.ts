// The texts of a capture, pure: the mockups C3 to C9 and the capture-screen delta.
import type { CaptureState, CaptureToSend } from '@/features/offline/captures';

import { choicesOf, contentOf, duplicateMessage, megabytes, stateText } from './texts';

const base = {
  clientId: '01M7A5K2800000000000000000',
  isPrivate: false,
  capturedMs: Date.parse('2026-12-08T09:38:00+01:00'),
  state: { kind: 'waiting' } as CaptureState,
};
const aLink = (overrides: Partial<typeof base> = {}): CaptureToSend => ({
  ...base,
  kind: 'link',
  url: 'https://example.com/a',
  ...overrides,
});
const aNote = (note: string): CaptureToSend => ({ ...base, kind: 'note', note });
const anImage: CaptureToSend = { ...base, kind: 'image', format: 'webp', size: 2_500_000 };

test.each([
  [1, '0,1 Mo'],
  [2_500_000, '2,4 Mo'],
  [20_971_520, '20,0 Mo'],
  [20_971_521, '20,1 Mo'],
])('%d bytes read %s, rounded up', (bytes, text) => {
  expect(megabytes(bytes)).toBe(text);
});

describe('what a line shows of its capture', () => {
  test.each([
    ['https://example.com/a', 'example.com/a'],
    ['HTTP://example.com', 'example.com'],
  ])('%s without its scheme', (url, text) => {
    expect(contentOf({ ...base, kind: 'link', url })).toBe(text);
  });

  test('the first non-empty line of a note', () => {
    expect(contentOf(aNote(' \n\n  Idée\nla suite'))).toBe('Idée');
  });

  test('the format and the size of an image', () => {
    expect(contentOf(anImage)).toBe('Image · WebP · 2,4 Mo');
  });

  test('a head of a very long line, never half a character', () => {
    const text = contentOf(aNote('🌱'.repeat(500_000)));
    expect(text.length).toBeLessThan(400);
    expect(text).toMatch(/^(🌱)+…$/u);
  });
});

describe('what a line says of its state', () => {
  test.each<[CaptureState, string, string]>([
    [{ kind: 'waiting' }, 'Pas encore envoyée · 09:38', 'Privée · pas encore envoyée · 09:38'],
    [{ kind: 'sending' }, 'Envoi…', 'Privée · envoi…'],
    [{ kind: 'accepted', itemId: null }, 'Envoyée', 'Privée · envoyée'],
    [
      { kind: 'refused', status: 400, detail: "L'URL n'est pas valide." },
      "Refusée : L'URL n'est pas valide.",
      "Privée · refusée : L'URL n'est pas valide.",
    ],
    [
      { kind: 'refused', status: 404, detail: null },
      'Refusée : Le serveur a refusé cette capture (HTTP 404).',
      'Privée · refusée : Le serveur a refusé cette capture (HTTP 404).',
    ],
  ])('%j', (state, said, saidPrivate) => {
    expect(stateText(aLink({ state }))).toBe(said);
    expect(stateText(aLink({ state, isPrivate: true }))).toBe(saidPrivate);
  });
});

describe('what a touched line offers', () => {
  const refused = { kind: 'refused', status: 400, detail: null } as const;
  const copyLink = { label: 'Copier le lien', text: 'https://example.com/a' };

  test.each<[string, CaptureToSend, ReturnType<typeof choicesOf>]>([
    [
      'a waiting link',
      aLink(),
      {
        title: 'Pas encore envoyée. Retirée, elle ne partira pas.',
        copy: copyLink,
        removable: true,
      },
    ],
    [
      'a refused link',
      aLink({ state: refused }),
      {
        title:
          "Refusée par Hippo. Copie le lien pour le garder ailleurs, ou retire la capture de l'iPhone.",
        copy: copyLink,
        removable: true,
      },
    ],
    [
      'a refused note',
      { ...aNote('Idée'), state: refused },
      {
        title:
          "Refusée par Hippo. Copie le texte pour le garder ailleurs, ou retire la capture de l'iPhone.",
        copy: { label: 'Copier le texte', text: 'Idée' },
        removable: true,
      },
    ],
    [
      'a refused image',
      { ...anImage, state: refused },
      {
        title:
          "Refusée par Hippo. L'image reste dans Photos : tu peux retirer la capture de l'iPhone.",
        copy: null,
        removable: true,
      },
    ],
    [
      'a link being sent',
      aLink({ state: { kind: 'sending' } }),
      { title: undefined, copy: copyLink, removable: false },
    ],
    [
      'an accepted image',
      { ...anImage, state: { kind: 'accepted', itemId: null } },
      { title: undefined, copy: null, removable: false },
    ],
  ])('%s', (_, capture, choices) => {
    expect(choicesOf(capture)).toEqual(choices);
  });
});

test.each([
  [false, false, 'Ce lien était déjà enregistré.'],
  [true, false, 'Ce lien était déjà enregistré. Ta note lui a été ajoutée.'],
  [false, true, 'Ce lien était déjà enregistré. Il est maintenant privé.'],
  [
    true,
    true,
    'Ce lien était déjà enregistré. Ta note lui a été ajoutée. Il est maintenant privé.',
  ],
])('a duplicate, with a note %s, private %s', (withNote, isPrivate, message) => {
  expect(duplicateMessage({ withNote, isPrivate })).toBe(message);
});
