// The texts of the groups of Réglages, of the failures, of the export and of the gestures (mockups S1
// to S5, settings design D5, D6; edition-redesign design D13; reading-gestures design D5; bare-screens
// design D5). Pure: no React. The reasons of a failure are the fiche's (`failureReasonOf`), the names of
// the actions those of the edition's list and of the actions of an item of « À lire » (`itemActionTexts`).
import { actionTexts } from '@/features/edition/storyActions';
import { itemActionTexts } from '@/features/item-actions/itemActions';
import type { GestureAction, GestureKind } from '@/features/offline/useGestures';

/** A value not known yet, drawn as a dash; VoiceOver reads the session text « en attente ». */
export const PENDING_VALUE = '–';
export const PENDING_LABEL = 'en attente';

/** The groups of Réglages; « Échecs » is in `failureTexts` (bare-screens design D5). */
export const sectionTexts = {
  morning: 'Le matin',
  gestures: 'Gestes',
  appearance: 'Apparence',
  application: 'Application',
} as const;

/** The way to the topics and the sources of the watch (RG-126). */
export const NEWS_ROW = 'Thèmes et sources';

export const serverTexts = {
  title: 'Le serveur',
  lastSync: 'Dernière synchro',
  never: 'Jamais',
  items: "Éléments sur l'iPhone",
} as const;

export type GestureSide = 'right' | 'left';

export const gestureTexts = {
  /** The row that unfolds each. */
  title: {
    edition: "Gestes de l'édition",
    item: 'Gestes de «\u00a0À lire\u00a0»',
  } satisfies Record<GestureKind, string>,
  side: {
    right: 'Glisser vers la droite',
    left: 'Glisser vers la gauche',
  } satisfies Record<GestureSide, string>,
  /** The note under the two sides. */
  note: {
    edition:
      "Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans l'écran de chaque événement.",
    item: "Les boutons sous le paquet font les mêmes actions. Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans la fiche.",
  } satisfies Record<GestureKind, string>,
  unsaved: 'Réglage non enregistré\u00a0: serveur injoignable. Réessaie avec le réseau.',
  /** The copy cannot be read: the setting held is not known, so it is not changed. */
  unknown: "Réglage illisible\u00a0: copie locale indisponible. Ferme puis rouvre l'appli.",
} as const;

const NO_ACTION = 'Aucune';

/**
 * The name of what a side does. For the edition, as its list names its actions (RG-134): « Lue ou
 * non lue », « Garder », « Suivre », « Pas pour moi », « Aucune ». For « À lire » (RG-137): « Lu ou
 * non lu », « Épingler », « Annoter… », « Corriger… », « Aucune », as the actions of an item name
 * them (`itemActionTexts.names`).
 */
export const gestureNames: {
  readonly [K in GestureKind]: Readonly<Record<GestureAction<K>, string>>;
} = {
  edition: {
    read: `${actionTexts.readWord} ou ${actionTexts.unreadWord.toLowerCase()}`,
    keep: actionTexts.keep,
    follow: actionTexts.follow,
    dismiss: actionTexts.dismiss,
    none: NO_ACTION,
  },
  item: { ...itemActionTexts.names, none: NO_ACTION },
};

/**
 * The choices of a side, then « Aucune »: for the edition in the order of the menu of a line, for
 * « À lire » in Ghislain's order (reading-gestures design D5).
 */
export const GESTURE_CHOICES: { readonly [K in GestureKind]: readonly GestureAction<K>[] } = {
  edition: ['read', 'keep', 'follow', 'dismiss', 'none'],
  item: ['read', 'pin', 'annotate', 'correct', 'none'],
};

export const failureTexts = {
  title: 'Échecs',
  none: 'Aucun échec.',
  retry: 'Relancer',
  /** Session text: while « Relancer » waits for its answer. */
  sending: 'Envoi…',
  privateItem: 'Privé · jamais relancé',
  /** Session text: the hint of a row, which opens the item. */
  openHint: "Ouvre l'élément",
  footnote: "« Relancer » remet l'élément dans la file de la nuit, au tarif du batch.",
} as const;

/** « Échecs · 2 », « Échecs » without any. */
export function failuresTitle(count: number): string {
  return count === 0 ? failureTexts.title : `${failureTexts.title} · ${count}`;
}

/** The accessibility label of « Relancer » on a row: the item it queues again. */
export function retryLabel(title: string): string {
  return `${failureTexts.retry} ${title}`;
}

export const exportTexts = {
  action: 'Exporter en Markdown',
  footnote:
    'Une archive zip : un fichier par élément, rangé par catégorie, avec ses images. Compatible Obsidian.',
  /** Session texts: the failure and its button. */
  failed: "L'export n'a pas abouti.",
  retry: 'Réessayer',
  cancel: 'Annuler',
} as const;

/** S5: said before anything is downloaded (RG-92). */
export const exportConfirmation = {
  title: 'Exporter toutes les fiches ?',
  message:
    "L'archive contient aussi les éléments privés. Si tu l'enregistres dans iCloud Drive, elle quitte le NAS.",
  verb: 'Exporter',
  /** Not a deletion: « Exporter » is not red. */
  destructive: false,
} as const;

/** « Préparation de l'archive… 2,4 Mo »: megabytes of 1 000 000 bytes, one decimal. */
export function exportProgressText(bytesWritten: number): string {
  const text = "Préparation de l'archive…";
  if (bytesWritten <= 0) {
    return text;
  }
  const megabytes = (Math.round(bytesWritten / 100_000) / 10).toFixed(1).replace('.', ',');
  return `${text} ${megabytes} Mo`;
}
