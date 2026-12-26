// The texts of the capture (mockups C1 to C9, specs/capture-screen). Pure: no React.
import type {
  CaptureNotice,
  CaptureState,
  CaptureToSend,
  ImageFormat,
} from '@/features/offline/captures';
import { formatTime } from '@/ui/dates';

/** Never at the end of a line. */
const nb = '\u00a0';

export const captureTexts = {
  title: 'Capturer',
  cancel: 'Annuler',
  save: 'Enregistrer',
  kinds: 'Forme de la capture',
  link: 'Lien',
  note: 'Note',
  image: 'Image',
  url: 'Adresse du lien',
  paste: 'Coller',
  noteText: 'Texte de la note',
  captureNote: 'Note (facultative)',
  linkNotePlaceholder: "Pourquoi tu le gardes ? L'IA en tient compte dans la fiche.",
  imageNotePlaceholder: "Pourquoi tu la gardes ? L'IA en tient compte dans la fiche.",
  /** While « Privé » is on: no AI reads the note (RG-12). */
  privateLinkNotePlaceholder: 'Pourquoi tu le gardes ?',
  privateImageNotePlaceholder: 'Pourquoi tu la gardes ?',
  /** Session text: read by VoiceOver after the name of a starter. */
  starterHint: "S'ajoute à la fin de la note",
  private: 'Privé',
  privateNote: "Un élément privé attend dans À trier et n'est jamais envoyé à l'IA.",
  choosePhoto: 'Choisir une photo',
  chooseAnother: 'Choisir une autre photo',
  /** Session text: while iOS gives the chosen photo, which may come from iCloud. */
  choosing: 'Chargement de la photo…',
  original: "Envoyée telle quelle, l'original.",
  abandonTitle: 'Abandonner la capture ?',
  abandon: 'Abandonner',
  goOn: 'Continuer',
  notKept: 'Enregistrement impossible',
  /** Session text: under « Enregistrement impossible ». */
  notKeptMessage:
    "La capture n'a pas pu être gardée sur l'iPhone. Ce que tu as saisi est toujours là.",
} as const;

export const errorTexts = {
  notALink: "Ce n'est pas un lien web.",
  unreadable: 'Photo illisible. Choisis-en une autre.',
  imageTooHeavy: 'Image trop lourde : 20 Mo au plus.',
  /** Session text: an image and its note, each within its limit, over the server's together. */
  tooLongTogether: 'Texte trop long avec cette image : 21 Mo au plus ensemble.',
} as const;

export const toSendTexts = {
  title: 'À envoyer',
  remove: 'Retirer',
  cancel: 'Annuler',
  /** Session text: read by VoiceOver once a link or a text is copied. */
  copied: 'Copié',
  /** Session texts: the queue could not be written. */
  notRemoved: 'Retrait impossible',
  notRemovedMessage: 'La capture est toujours là. Réessaie.',
} as const;

export const noticeTexts = {
  duplicate: 'Déjà dans Hippo',
  ok: 'OK',
  open: 'Ouvrir',
  imageLost: "Une image n'a pas pu partir",
  imageLostMessage:
    "iOS a fait de la place et l'a effacée avant l'envoi. Elle est toujours dans Photos : capture-la de nouveau.",
} as const;

/**
 * What became of a capture, once the sheet is closed. « Enregistré » is what the server accepted
 * only, in the words of the share extension; a private one never waits for the night (RG-12).
 */
export const saidTexts = {
  filed: 'Enregistré. Hippo le range dans la nuit.',
  private: 'Enregistré. Privé : il attend dans À trier.',
  refused: `Hippo a refusé cette capture. La raison est dans «${nb}${toSendTexts.title}${nb}».`,
  /** Its request is under way: nothing tells yet that it will arrive. */
  sending: 'Envoi en cours…',
  kept: "Gardé sur l'iPhone. Il partira dès que possible.",
} as const;

const MEGABYTE = 1_048_576;

/** A size in megabytes of 1 048 576 bytes, one decimal rounded up, as the share extension's. */
export function megabytes(bytes: number): string {
  const tenths = Math.ceil((bytes * 10) / MEGABYTE);
  return `${Math.floor(tenths / 10)},${tenths % 10} Mo`;
}

/** « Texte trop long : 1,2 Mo, 1 Mo au plus. » */
export function tooLongText(bytes: number): string {
  return `Texte trop long : ${megabytes(bytes)}, 1 Mo au plus.`;
}

/** The refusal of a photo by its file extension, empty when it has none. */
export function unsupportedText(extension: string): string {
  const format = extension === '' ? '' : ` : ${extension.toUpperCase()}`;
  return `Format non pris en charge${format}. Hippo garde les photos JPEG, PNG, HEIC et WebP.`;
}

const formatNames: Record<ImageFormat, string> = {
  heic: 'HEIC',
  png: 'PNG',
  webp: 'WebP',
  jpeg: 'JPEG',
};

/** « Image · HEIC · 2,4 Mo ». */
export function imageCaption(format: ImageFormat, size: number): string {
  return `${captureTexts.image} · ${formatNames[format]} · ${megabytes(size)}`;
}

/** Enough for any line at the largest text size: a note's first line may weigh 1 MB. */
const LINE_LENGTH = 300;

function headOf(line: string): string {
  if (line.length <= LINE_LENGTH) {
    return line;
  }
  // Never half of a character written in two code units.
  return `${line.slice(0, LINE_LENGTH).replace(/[\uD800-\uDBFF]$/, '')}…`;
}

/** What tells a capture to send: its URL without scheme, its note's first line, or its image. */
export function contentOf(capture: CaptureToSend): string {
  switch (capture.kind) {
    case 'link':
      return headOf(capture.url.replace(/^https?:\/\//i, ''));
    case 'note':
      // Trimmed when it was captured (RG-09): its first line is not empty.
      return headOf(capture.note.trim().split('\n', 1)[0]?.trim() ?? '');
    case 'image':
      return imageCaption(capture.format, capture.size);
  }
}

function stateOf(state: CaptureState, capturedMs: number): string {
  switch (state.kind) {
    case 'waiting':
      return `Pas encore envoyée · ${formatTime(capturedMs)}`;
    case 'sending':
      return 'Envoi…';
    case 'accepted':
      return 'Envoyée';
    case 'refused':
      return `Refusée : ${state.detail ?? `Le serveur a refusé cette capture (HTTP ${state.status}).`}`;
  }
}

/** Where a capture to send stands, « Privée » first. */
export function stateText({ state, capturedMs, isPrivate }: CaptureToSend): string {
  const text = stateOf(state, capturedMs);
  return isPrivate ? `Privée · ${text.charAt(0).toLowerCase()}${text.slice(1)}` : text;
}

export type LineChoices = {
  /** Said above the choices; nothing while the capture is being sent, or once it is. */
  title: string | undefined;
  copy: { label: string; text: string } | null;
  removable: boolean;
};

/** What touching the line of a capture offers (C7): never « Retirer » once its sending started. */
export function choicesOf(capture: CaptureToSend): LineChoices {
  const copy =
    capture.kind === 'link'
      ? { label: 'Copier le lien', text: capture.url }
      : capture.kind === 'note'
        ? { label: 'Copier le texte', text: capture.note }
        : null;
  switch (capture.state.kind) {
    case 'waiting':
      return { title: 'Pas encore envoyée. Retirée, elle ne partira pas.', copy, removable: true };
    case 'refused':
      return { title: refusedTitle(capture.kind), copy, removable: true };
    case 'sending':
    case 'accepted':
      return { title: undefined, copy, removable: false };
  }
}

function refusedTitle(kind: CaptureToSend['kind']): string {
  switch (kind) {
    case 'link':
      return "Refusée par Hippo. Copie le lien pour le garder ailleurs, ou retire la capture de l'iPhone.";
    case 'note':
      return "Refusée par Hippo. Copie le texte pour le garder ailleurs, ou retire la capture de l'iPhone.";
    case 'image':
      // Session text: the mockup is the one of a link.
      return "Refusée par Hippo. L'image reste dans Photos : tu peux retirer la capture de l'iPhone.";
  }
}

type Duplicate = Extract<CaptureNotice, { kind: 'duplicate' }>;

/** What « Déjà dans Hippo » says (RG-04, RG-15). */
export function duplicateMessage({
  withNote,
  isPrivate,
}: Pick<Duplicate, 'withNote' | 'isPrivate'>): string {
  return [
    'Ce lien était déjà enregistré.',
    withNote && 'Ta note lui a été ajoutée.',
    isPrivate && 'Il est maintenant privé.',
  ]
    .filter(Boolean)
    .join(' ');
}
