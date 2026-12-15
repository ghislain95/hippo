// The form of the Capture sheet (app-capture design D11), pure: what each form holds, what is valid,
// what is said and what « Enregistrer » captures. Nothing is logged: it is the user's own content.
import {
  textCaptureBody,
  type CaptureDraft,
  type CaptureToSend,
  type ImageFormat,
} from '@/features/offline/captures';

import { errorTexts, tooLongText, unsupportedText } from './texts';

const MEGABYTE = 1_048_576;
/** The server's limit of a JSON body, and of the capture note of an image (RG-02). */
const MAX_TEXT_BYTES = MEGABYTE;
const MAX_IMAGE_BYTES = 20 * MEGABYTE;
/** The server's limit of a whole image body. */
const MAX_IMAGE_BODY_BYTES = 21 * MEGABYTE;
/** Kept for the rest of a multipart body: its boundaries, headers and short fields (design D7). */
const MULTIPART_ALLOWANCE = 4096;
/** A code unit weighs at most an escape, `\u0001`, in a JSON text. */
const MAX_JSON_BYTES_PER_UNIT = 6;
/** More than the rest of a JSON body: its member names, capture id and source. */
const JSON_ALLOWANCE = 1024;
/** Any capture id weighs the same: the real one is drawn when the capture is kept. */
const ANY_CLIENT_ID = '0'.repeat(26);

/** The picker's file, its extension without the dot, its size measured on it. */
type ChosenPhoto = { kind: 'chosen'; uri: string; extension: string; size: number };
export type Photo = { kind: 'none' } | ChosenPhoto;
/** What the picker answered: iOS may fail to give the chosen photo. */
export type PickedPhoto = ChosenPhoto | { kind: 'unreadable' };

type TextField = 'url' | 'linkNote' | 'note' | 'imageNote';

/** What the sheet holds: every form keeps its own until the sheet closes. */
export type CaptureForm = Record<TextField, string> & {
  /** The form shown, the only one captured. */
  kind: CaptureToSend['kind'];
  photo: Photo;
  /** The picker is open, or iOS is giving its photo. */
  choosing: boolean;
  /** iOS could not give the photo chosen last. */
  unreadable: boolean;
  isPrivate: boolean;
};

/** « Privé » is off each time the sheet opens (RG-10). */
export const EMPTY_FORM: CaptureForm = {
  kind: 'link',
  url: '',
  linkNote: '',
  note: '',
  photo: { kind: 'none' },
  choosing: false,
  unreadable: false,
  imageNote: '',
  isPrivate: false,
};

export type CaptureFormAction =
  | { type: 'kind'; kind: CaptureForm['kind'] }
  | { type: 'typed'; field: TextField; text: string }
  | { type: 'private'; isPrivate: boolean }
  | { type: 'choosing' }
  /** The picker has answered; null when it was cancelled: the photo chosen before stays. */
  | { type: 'photo'; photo: PickedPhoto | null };

export function captureForm(form: CaptureForm, action: CaptureFormAction): CaptureForm {
  switch (action.type) {
    case 'kind':
      return { ...form, kind: action.kind };
    case 'typed':
      return { ...form, [action.field]: action.text };
    case 'private':
      return { ...form, isPrivate: action.isPrivate };
    case 'choosing':
      return { ...form, choosing: true, unreadable: false };
    case 'photo':
      return { ...form, choosing: false, ...pickedOver(form.photo, action.photo) };
  }
}

/** A photo that cannot be read leaves the one chosen before, when that one can be saved. */
function pickedOver(
  before: Photo,
  picked: PickedPhoto | null,
): Pick<CaptureForm, 'photo' | 'unreadable'> {
  if (picked === null) {
    return { photo: before, unreadable: false };
  }
  if (picked.kind === 'chosen') {
    return { photo: picked, unreadable: false };
  }
  const usable = before.kind === 'chosen' && photoProblem(before) === null;
  return { photo: usable ? before : { kind: 'none' }, unreadable: true };
}

/** Whether closing the sheet would lose something: a text of any form, or a photo. */
export function holdsContent(form: CaptureForm): boolean {
  return (
    form.photo.kind === 'chosen' ||
    [form.url, form.linkNote, form.note, form.imageNote].some((text) => text.trim() !== '')
  );
}

/** What the form shown is worth. */
export type FormCheck = {
  /** Why its link or its photo cannot be saved, said under it. */
  contentError: string | null;
  /** Why its capture note, or the text of a note, cannot be. */
  noteError: string | null;
  /** What « Enregistrer » captures; null while the form cannot be saved. */
  draft: CaptureDraft | null;
};

export function checkForm(form: CaptureForm): FormCheck {
  switch (form.kind) {
    case 'link':
      return checkLink(form);
    case 'note':
      return checkNote(form);
    case 'image':
      return checkImage(form);
  }
}

function checkLink({ url: typed, linkNote: userNote, isPrivate }: CaptureForm): FormCheck {
  const url = typed.trim();
  const draft = { kind: 'link', url, userNote, isPrivate } as const;
  const tooLong = oversize(draft);
  // Said under the field that makes the body too long.
  const urlTooLong = tooLong === null ? null : oversize({ ...draft, userNote: '' });
  const contentError =
    url !== '' && !isWebLink(url)
      ? errorTexts.notALink
      : urlTooLong === null
        ? null
        : tooLongText(urlTooLong);
  const noteError = tooLong !== null && urlTooLong === null ? tooLongText(tooLong) : null;
  return checked(url !== '', contentError, noteError, draft);
}

function checkNote({ note, isPrivate }: CaptureForm): FormCheck {
  const draft = { kind: 'note', note, isPrivate } as const;
  const tooLong = oversize(draft);
  return checked(note.trim() !== '', null, tooLong === null ? null : tooLongText(tooLong), draft);
}

function checkImage(form: CaptureForm): FormCheck {
  const { photo, choosing, unreadable, imageNote: userNote, isPrivate } = form;
  const noteBytes = utf8Size(userNote.trim());
  const ownNoteError = noteBytes > MAX_TEXT_BYTES ? tooLongText(noteBytes) : null;
  const unreadableError = unreadable ? errorTexts.unreadable : null;
  if (photo.kind === 'none') {
    return { contentError: unreadableError, noteError: ownNoteError, draft: null };
  }
  const problem = photoProblem(photo);
  const format = formatOf(photo.extension);
  if (problem !== null || format === null) {
    return { contentError: problem, noteError: ownNoteError, draft: null };
  }
  const tooLongTogether = photo.size + noteBytes + MULTIPART_ALLOWANCE > MAX_IMAGE_BODY_BYTES;
  const noteError = ownNoteError ?? (tooLongTogether ? errorTexts.tooLongTogether : null);
  const draft = { kind: 'image', uri: photo.uri, format, userNote, isPrivate } as const;
  // The photo that could not be read is not this one, which can still be saved.
  return { ...checked(!choosing, null, noteError, draft), contentError: unreadableError };
}

/** Why a photo cannot be saved, by its format then its size; null when it can be (RG-02). */
function photoProblem({ extension, size }: ChosenPhoto): string | null {
  if (formatOf(extension) === null) {
    return unsupportedText(extension);
  }
  return size > MAX_IMAGE_BYTES ? errorTexts.imageTooHeavy : null;
}

function checked(
  complete: boolean,
  contentError: string | null,
  noteError: string | null,
  draft: CaptureDraft,
): FormCheck {
  const valid = complete && contentError === null && noteError === null;
  return { contentError, noteError, draft: valid ? draft : null };
}

const WEB_LINK =
  /^https?:\/\/(?:[^\s/?#]*@)?(?:\[[0-9a-f:.]+\]|[^\s/?#@:[\]]+)(?::\d*)?(?:[/?#]\S*)?$/i;
/** A `%` without its two hexadecimal digits. */
const MALFORMED_ESCAPE = /%(?![0-9a-f]{2})/i;

/**
 * An absolute `http` or `https` URL with a host, without any space (RG-02), as the server checks
 * it. Patterns, not `URL`: the runtime's own accepts what the server refuses. Like Go's `url.Parse`,
 * a malformed `%` is refused everywhere but in the query.
 */
export function isWebLink(text: string): boolean {
  const withoutQuery = text.replace(/^([^?#]*)\?[^#]*/, '$1');
  return WEB_LINK.test(text) && !MALFORMED_ESCAPE.test(withoutQuery);
}

const formats: Record<string, ImageFormat> = {
  heic: 'heic',
  heif: 'heic',
  png: 'png',
  webp: 'webp',
  jpg: 'jpeg',
  jpeg: 'jpeg',
};

/** The format kept for a file extension; null for any other (RG-02). */
export function formatOf(extension: string): ImageFormat | null {
  return formats[extension.toLowerCase()] ?? null;
}

/** The bytes of the JSON body a link or a note is sent as, when over the limit; null within it. */
function oversize(draft: Exclude<CaptureDraft, { kind: 'image' }>): number | null {
  const length =
    draft.kind === 'link' ? draft.url.length + draft.userNote.length : draft.note.length;
  // Almost every text: too short to reach the limit, it is not measured at each keystroke.
  if (length * MAX_JSON_BYTES_PER_UNIT + JSON_ALLOWANCE <= MAX_TEXT_BYTES) {
    return null;
  }
  const size = utf8Size(JSON.stringify(textCaptureBody(draft, ANY_CLIENT_ID)));
  return size > MAX_TEXT_BYTES ? size : null;
}

/** The bytes of a text in UTF-8, without writing them. */
function utf8Size(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit < 0x80) {
      bytes += 1;
    } else if (unit < 0x800 || (unit >= 0xd800 && unit < 0xe000)) {
      // Half of a character of four bytes, for the last range.
      bytes += 2;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}
