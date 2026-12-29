// The native dialogs of the gestures (explore design D9): React Native's alerts and prompts, wrapped
// as promises. No decision here: texts come from confirmations.ts, problems.ts, renamePrompt.ts.
import { Alert } from 'react-native';

import type { Confirmation } from './confirmations';
import type { AlertText } from './problems';
import type { RenamePrompt } from './renamePrompt';

/** Says something, with « OK »; `then`, once it is pressed. */
export function tell({ title, message }: AlertText, then?: () => void): void {
  if (then === undefined) {
    Alert.alert(title, message);
  } else {
    Alert.alert(title, message, [{ text: 'OK', onPress: then }]);
  }
}

/** Asks before a merge, a deletion or a costly action; true once its verb is pressed. */
export function confirm({
  title,
  message,
  verb,
  destructive = true,
}: Confirmation): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Annuler', style: 'cancel', onPress: () => resolve(false) },
      { text: verb, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ]);
  });
}

/** Asks for a name; null when cancelled. iOS only, as the app (ADR-0012). */
export function askName({
  title,
  message,
  defaultValue,
  verb = 'Renommer',
}: RenamePrompt): Promise<string | null> {
  return new Promise((resolve) => {
    Alert.prompt(
      title,
      message,
      [
        { text: 'Annuler', style: 'cancel', onPress: () => resolve(null) },
        { text: verb, onPress: (typed?: string) => resolve(typed ?? '') },
      ],
      'plain-text',
      defaultValue,
    );
  });
}

/** H5: a merge without answer may have happened; true to send the very same request again. */
export function askRetryMerge(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      'Serveur injoignable',
      'La fusion a peut-être eu lieu. Réessayer la renvoie sans risque.',
      [
        { text: 'Annuler', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Réessayer', onPress: () => resolve(true) },
      ],
    );
  });
}

/** A completion of the review without answer may have been recorded; true to send it again. */
export function askRetryCompletion(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      'Pas de réseau',
      "La revue n'a peut-être pas été enregistrée. Réessayer la renvoie sans risque.",
      [
        { text: 'Annuler', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Réessayer', onPress: () => resolve(true) },
      ],
    );
  });
}
