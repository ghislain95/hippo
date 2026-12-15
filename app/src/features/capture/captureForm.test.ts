// The form of the Capture sheet (capture-screen, app-capture design D11), pure: what is valid, what
// is said and what is captured. The scenarios themselves are proved on the screen.
import type { CaptureDraft } from '@/features/offline/captures';

import {
  captureForm,
  checkForm,
  EMPTY_FORM,
  holdsContent,
  isWebLink,
  type CaptureForm,
  type CaptureFormAction,
} from './captureForm';

const MB = 1_048_576;

const after = (...actions: CaptureFormAction[]): CaptureForm =>
  actions.reduce(captureForm, EMPTY_FORM);
const typed = (field: 'url' | 'linkNote' | 'note' | 'imageNote', text: string) =>
  ({ type: 'typed', field, text }) as const;
const show = (kind: CaptureForm['kind']) => ({ type: 'kind', kind }) as const;
const chosen = (extension: string, size = 1000) =>
  ({
    type: 'photo',
    photo: { kind: 'chosen', uri: `file:///photo.${extension}`, extension, size },
  }) as const;

const linkOf = (url: string, linkNote = '') =>
  after(typed('url', url), typed('linkNote', linkNote));
const imageOf = (extension: string, size?: number, imageNote = '') =>
  after(show('image'), chosen(extension, size), typed('imageNote', imageNote));

describe('isWebLink', () => {
  test.each([
    'https://example.com',
    'http://example.com/a?b=c#d',
    'HTTPS://Example.com/A',
    'https://user:word@example.com:8443/a',
    'http://localhost:8080',
    'http://[::1]/a',
    'https://exämple.com/é',
    'https://example.com?q=1',
    'https://example.com/?q=100%',
    'https://example.com/caf%C3%A9#%41',
  ])('%s is a web link', (text) => {
    expect(isWebLink(text)).toBe(true);
  });

  test.each([
    '',
    'example.com',
    'pas un lien',
    'ftp://example.com',
    'https:example.com',
    'https://',
    'https:///a',
    'https://?q=1',
    'https://:8080/a',
    'https://user@/a',
    'https://example.com:port/a',
    'https://exa mple.com',
    'https://example.com/a b',
    'voir https://example.com',
    // Refused by the server's own parser: a `%` that escapes nothing, but in the query.
    'https://example.com/100%',
    'https://example.com/a#50%',
    'https://exa%mple.com',
    'https://us%zz@example.com',
    'https://example.com/%zz?a=1',
    'https://example.com/#a?b%',
  ])('%s is not', (text) => {
    expect(isWebLink(text)).toBe(false);
  });
});

describe('what is captured', () => {
  test('nothing from an empty form, and nothing is said', () => {
    for (const kind of ['link', 'note', 'image'] as const) {
      expect(checkForm(after(show(kind)))).toEqual({
        contentError: null,
        noteError: null,
        draft: null,
      });
    }
  });

  test.each<[string, CaptureForm, CaptureDraft]>([
    [
      'a link, its spaces removed, with its note',
      after(
        typed('url', ' https://example.com/a\n'),
        typed('linkNote', 'à tester'),
        typed('note', 'Idée'),
        typed('imageNote', 'Marché'),
        { type: 'private', isPrivate: true },
      ),
      { kind: 'link', url: 'https://example.com/a', userNote: 'à tester', isPrivate: true },
    ],
    [
      'a note alone',
      after(typed('url', 'https://example.com/a'), typed('note', 'Idée'), show('note')),
      { kind: 'note', note: 'Idée', isPrivate: false },
    ],
    [
      'an image with its own note',
      after(
        typed('linkNote', 'à tester'),
        typed('imageNote', 'Marché'),
        show('image'),
        chosen('png'),
      ),
      {
        kind: 'image',
        uri: 'file:///photo.png',
        format: 'png',
        userNote: 'Marché',
        isPrivate: false,
      },
    ],
  ])('%s', (_, form, draft) => {
    expect(checkForm(form)).toEqual({ contentError: null, noteError: null, draft });
  });

  test.each([
    ['heic', 'heic'],
    ['HEIF', 'heic'],
    ['PNG', 'png'],
    ['webp', 'webp'],
    ['jpg', 'jpeg'],
    ['JPEG', 'jpeg'],
  ])('a .%s photo is a %s', (extension, format) => {
    expect(checkForm(imageOf(extension)).draft).toMatchObject({ format });
  });

  test.each([
    ['gif', 'GIF'],
    ['dng', 'DNG'],
  ])('a .%s photo is refused', (extension, label) => {
    expect(checkForm(imageOf(extension))).toEqual({
      contentError: `Format non pris en charge : ${label}. Hippo garde les photos JPEG, PNG, HEIC et WebP.`,
      noteError: null,
      draft: null,
    });
  });

  test('a photo without an extension is refused without naming a format', () => {
    expect(checkForm(imageOf('')).contentError).toBe(
      'Format non pris en charge. Hippo garde les photos JPEG, PNG, HEIC et WebP.',
    );
  });

  test('nothing while another photo is being chosen, the first being kept if it is cancelled', () => {
    const choosing = captureForm(imageOf('png'), { type: 'choosing' });
    expect(checkForm(choosing).draft).toBeNull();

    const cancelled = captureForm(choosing, { type: 'photo', photo: null });
    expect(checkForm(cancelled).draft).toMatchObject({ uri: 'file:///photo.png' });
  });

  const unreadable = { type: 'photo', photo: { kind: 'unreadable' } } as const;
  const UNREADABLE = 'Photo illisible. Choisis-en une autre.';

  test('a photo that cannot be read leaves the first, which can still be saved', () => {
    const form = captureForm(imageOf('png'), unreadable);
    expect(checkForm(form)).toMatchObject({
      contentError: UNREADABLE,
      draft: { uri: 'file:///photo.png' },
    });
    // Said until the picker is opened again.
    const cancelled = [{ type: 'choosing' }, { type: 'photo', photo: null }] as const;
    expect(checkForm(cancelled.reduce(captureForm, form))).toMatchObject({
      contentError: null,
      draft: { uri: 'file:///photo.png' },
    });
  });

  test.each([
    ['without any photo', after(show('image'))],
    ['after a photo that could not be saved', imageOf('gif')],
  ])('a photo that cannot be read, %s, leaves none', (_, form) => {
    expect(captureForm(form, unreadable).photo).toEqual({ kind: 'none' });
    expect(checkForm(captureForm(form, unreadable))).toMatchObject({
      contentError: UNREADABLE,
      draft: null,
    });
  });
});

describe('the sizes (RG-02)', () => {
  /** The bytes of a capture's JSON around its text, escapes apart. */
  const envelope = (body: object) =>
    JSON.stringify({ ...body, is_private: false, client_id: 'X'.repeat(26), source: 'manual' })
      .length;

  test('a note fits up to 1 MB of body, its UTF-8 and its JSON escapes counted', () => {
    const room = MB - envelope({ note: '' });
    const noteOf = (text: string) => checkForm(after(show('note'), typed('note', text)));

    expect(noteOf('a'.repeat(room)).draft).not.toBeNull();
    expect(noteOf('a'.repeat(room + 1))).toMatchObject({
      noteError: 'Texte trop long : 1,1 Mo, 1 Mo au plus.',
      draft: null,
    });
    // Two bytes each, then four bytes for two code units, then an escaped line break.
    expect(noteOf('é'.repeat(Math.floor(room / 2))).draft).not.toBeNull();
    expect(noteOf('é'.repeat(Math.floor(room / 2) + 1)).draft).toBeNull();
    expect(noteOf('🌱'.repeat(Math.floor(room / 4))).draft).not.toBeNull();
    expect(noteOf('🌱'.repeat(Math.floor(room / 4) + 1)).draft).toBeNull();
    expect(noteOf(`a${'\n'.repeat(Math.floor(room / 2))}a`).draft).toBeNull();
    // Six bytes for one code unit, the most there is.
    expect(noteOf('\u0001'.repeat(Math.floor(room / 6))).draft).not.toBeNull();
    expect(noteOf('\u0001'.repeat(Math.floor(room / 6) + 1)).draft).toBeNull();
    // What is trimmed does not count.
    expect(noteOf(`a${' '.repeat(MB)}`).draft).not.toBeNull();
  });

  test('a short text is not measured at each keystroke', () => {
    const measured = jest.spyOn(JSON, 'stringify');
    expect(checkForm(linkOf('https://example.com/a', 'à tester')).draft).not.toBeNull();
    expect(measured).not.toHaveBeenCalled();
    measured.mockRestore();
  });

  test('a link too long is said under the field that makes it so', () => {
    const url = 'https://example.com/';
    expect(checkForm(linkOf(url, 'a'.repeat(MB)))).toEqual({
      contentError: null,
      noteError: 'Texte trop long : 1,1 Mo, 1 Mo au plus.',
      draft: null,
    });
    expect(checkForm(linkOf(url + 'a'.repeat(MB)))).toEqual({
      contentError: 'Texte trop long : 1,1 Mo, 1 Mo au plus.',
      noteError: null,
      draft: null,
    });
  });

  test('an image fits up to 20 MB, its note up to 1 MB, both under 21 MB', () => {
    expect(checkForm(imageOf('png', 20 * MB)).draft).not.toBeNull();
    expect(checkForm(imageOf('png', 20 * MB + 1))).toEqual({
      contentError: 'Image trop lourde : 20 Mo au plus.',
      noteError: null,
      draft: null,
    });
    expect(checkForm(imageOf('png', 1000, 'a'.repeat(MB))).draft).not.toBeNull();
    expect(checkForm(imageOf('png', 1000, 'a'.repeat(MB + 1)))).toMatchObject({
      noteError: 'Texte trop long : 1,1 Mo, 1 Mo au plus.',
      draft: null,
    });
    expect(checkForm(imageOf('png', 20 * MB, 'a'.repeat(MB)))).toMatchObject({
      contentError: null,
      noteError: 'Texte trop long avec cette image : 21 Mo au plus ensemble.',
      draft: null,
    });
    // 4 KB are kept for the rest of the multipart body.
    expect(checkForm(imageOf('png', 20 * MB, 'a'.repeat(MB - 4096))).draft).not.toBeNull();
    expect(checkForm(imageOf('png', 20 * MB, 'a'.repeat(MB - 4095))).draft).toBeNull();
  });
});

describe('holdsContent, what closing would lose', () => {
  test.each<[string, CaptureForm, boolean]>([
    ['an empty form', EMPTY_FORM, false],
    ['Privé alone', after({ type: 'private', isPrivate: true }), false],
    ['blank texts', after(typed('url', ' '), typed('note', '\n')), false],
    ['a photo that cannot be read', after({ type: 'photo', photo: { kind: 'unreadable' } }), false],
    ['a text of a hidden form', after(typed('note', 'Idée'), show('link')), true],
    ['a capture note alone', after(typed('linkNote', 'à tester')), true],
    ['a photo, even refused', imageOf('gif'), true],
  ])('%s: %s', (_, form, expected) => {
    expect(holdsContent(form)).toBe(expected);
  });
});
