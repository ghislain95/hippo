import { useContext, useEffect } from 'react';
import { Alert } from 'react-native';

import type { Refusal } from '@/features/offline/replay';
import { SyncContext } from '@/features/offline/useSyncState';

const TITLE = "Une modification n'a pas pu être appliquée";
const PROBLEM = 'urn:hippo:problem:';

/** What a refusal says, by the problem type answered (G6 and the session texts, design D6). */
function messageOf(refusal: Refusal): string {
  if (refusal.kind === 'shopping') {
    return "Un changement de la liste de courses n'a pas pu être appliqué.";
  }
  switch (refusal.problemType) {
    case `${PROBLEM}unknown-category`:
      return "La catégorie choisie n'existe plus. L'élément garde celle du serveur.";
    case `${PROBLEM}unknown-content-type`:
      return "Le type choisi n'existe plus. L'élément garde celui du serveur.";
    case `${PROBLEM}invalid-tag`:
    case `${PROBLEM}too-many-tags`:
      return "Ces tags n'ont pas été acceptés. L'élément garde ceux du serveur.";
    default:
      return "Le serveur a refusé cette modification. L'élément garde la valeur du serveur.";
  }
}

/** The alert of a replay run that had refusals: one line per distinct message (pure). */
export function refusalAlert(refusals: readonly Refusal[]): { title: string; message: string } {
  return { title: TITLE, message: [...new Set(refusals.map(messageOf))].join('\n') };
}

/**
 * Says once, per replay run, that writes of the queue were refused (RG-102, item-fiche design
 * D6). Mounted once under `SyncProvider`; draws nothing. The refusals carry no value, id nor
 * name, and nothing is logged.
 */
export function ReplayRefusals() {
  const engine = useContext(SyncContext);
  useEffect(() => {
    if (engine === null) {
      return undefined;
    }
    return engine.onRefusals((refusals) => {
      const { title, message } = refusalAlert(refusals);
      Alert.alert(title, message);
    });
  }, [engine]);
  return null;
}
