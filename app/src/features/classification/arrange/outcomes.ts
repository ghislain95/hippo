// What is said of the answer to « Terminé » (category-order design D8). Pure: the work stays on the
// screen whatever it is, and each text says what to do with it.
import { alertOf, type AlertText, type WriteOutcome } from '../problems';

const CHANGED: AlertText = {
  title: 'Tes catégories ont changé',
  message:
    "L'une d'elles a été modifiée entre-temps : rien n'a été enregistré. Vérifie ton rangement, puis touche « Terminé ».",
};
const NO_NETWORK: AlertText = {
  title: 'Pas de réseau',
  message: "Ton rangement reste à l'écran. Touche « Terminé » une fois connecté.",
};
/**
 * Said when the copy changed and some of the user's moves do not hold on it any more. Not the words
 * of a refusal: nothing was sent, or it was and the rest of it is saved.
 */
export const TAKEN_OUT: AlertText = {
  title: CHANGED.title,
  message:
    "Ce qui n'est plus possible a été retiré. Vérifie ton rangement, puis touche « Terminé ».",
};
/** A server older than the gesture: it knows no such route, and answers `404` for nothing else. */
const OLDER_SERVER: AlertText = {
  title: 'Serveur pas encore à jour',
  message:
    'Il ne sait pas encore enregistrer un rangement. Réessaie après sa mise à jour de la nuit.',
};
/** The copy the arrangement was made on is behind the server. */
const MEANWHILE = new Set<string | null>([
  'urn:hippo:problem:unknown-category',
  'urn:hippo:problem:category-loop',
]);

/** Whether an outcome says that the categories changed meanwhile. */
export const saysChanged = (outcome: WriteOutcome<unknown>): boolean =>
  arrangeAlertOf(outcome) === CHANGED;

/** The alert that tells an outcome; null when nothing is said by an alert. */
export function arrangeAlertOf(outcome: WriteOutcome<unknown>): AlertText | null {
  switch (outcome.kind) {
    case 'noAnswer':
      return NO_NETWORK;
    case 'nameTaken':
      return CHANGED;
    case 'gone':
      return OLDER_SERVER;
    case 'refused':
      return MEANWHILE.has(outcome.type) ? CHANGED : alertOf(outcome, 'category');
    default:
      return alertOf(outcome, 'category');
  }
}
