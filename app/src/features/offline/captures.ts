import type { components } from '@/api/schema.gen';
import type { CaptureFields } from '@/api/upload';

// No log in this module (app-capture design D12): a capture is the user's own content.

/** The formats of an image Hippo keeps as they are (RG-02), with the type declared for each. */
export const IMAGE_TYPES = {
  heic: 'image/heic',
  png: 'image/png',
  webp: 'image/webp',
  jpeg: 'image/jpeg',
} as const;

export type ImageFormat = keyof typeof IMAGE_TYPES;

/**
 * What the Capture sheet captures, already checked by it (RG-02, the sizes): its texts are trimmed
 * here, and a blank capture note is left out (RG-09). A note has no capture note (RG-07).
 */
export type CaptureDraft =
  /** `source` for an article kept from an edition (RG-125); made by hand without it. */
  | { kind: 'link'; url: string; userNote: string; isPrivate: boolean; source?: 'rss' }
  | { kind: 'note'; note: string; isPrivate: boolean }
  /** `uri` is the picker's file: copied when the capture is kept, then deleted. */
  | { kind: 'image'; uri: string; format: ImageFormat; userNote: string; isPrivate: boolean };

type TextDraft = Exclude<CaptureDraft, { kind: 'image' }>;
type ImageDraft = Extract<CaptureDraft, { kind: 'image' }>;

/** The body of a link or a note, as the contract takes it. */
export type TextCaptureBody = components['schemas']['CaptureRequest'];

/** The JSON body of a link or a note, kept in the queue and sent as it is at each sending. */
export function textCaptureBody(draft: TextDraft, clientId: string): TextCaptureBody {
  const content =
    draft.kind === 'link'
      ? { url: draft.url.trim(), ...userNoteOf(draft.userNote) }
      : { note: draft.note.trim() };
  const source = (draft.kind === 'link' ? draft.source : undefined) ?? 'manual';
  return { ...content, is_private: draft.isPrivate, client_id: clientId, source };
}

/** The text fields sent with an image. */
export function imageCaptureFields(draft: ImageDraft, clientId: string): CaptureFields {
  return {
    ...userNoteOf(draft.userNote),
    is_private: draft.isPrivate,
    client_id: clientId,
    source: 'manual',
  };
}

function userNoteOf(text: string): { user_note?: string } {
  const trimmed = text.trim();
  return trimmed === '' ? {} : { user_note: trimmed };
}

/** The file of a capture's image: a neutral name, the photo's own never leaves (design D4). */
export function imageFileName(clientId: string, format: ImageFormat): string {
  return `${clientId}.${format}`;
}

/** What becomes of a capture until its item arrives. */
export type CaptureState =
  | { kind: 'waiting' }
  /** Its request is under way: it cannot be removed. */
  | { kind: 'sending' }
  /** Never sent again; `detail` is the server's own text, null when it gave none. */
  | { kind: 'refused'; status: number; detail: string | null }
  /** Its item is not in the copy yet; null when the answer did not say which one. */
  | { kind: 'accepted'; itemId: string | null };

/** A capture to send, as « À envoyer » shows it. */
export type CaptureToSend = {
  clientId: string;
  isPrivate: boolean;
  /** When it was made, in milliseconds since the epoch. */
  capturedMs: number;
  state: CaptureState;
} & (
  | { kind: 'link'; url: string }
  | { kind: 'note'; note: string }
  | { kind: 'image'; format: ImageFormat; size: number }
);

/**
 * What the engine tells once about a capture (RG-04, RG-06, RG-15), nothing of its content. Told
 * once the answer is recorded.
 */
export type CaptureNotice =
  /** The very first sending of a link was answered `200`: it was already in Hippo. */
  | {
      kind: 'duplicate';
      clientId: string;
      itemId: string | null;
      withNote: boolean;
      isPrivate: boolean;
    }
  /** The server accepted any other capture, or refused it: it is not sent again. */
  | { kind: 'settled'; clientId: string; accepted: boolean }
  /** iOS deleted the image of one or more captures before they were sent: they were dropped. */
  | { kind: 'imageLost' };
