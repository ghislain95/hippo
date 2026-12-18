import { useContext, useEffect } from 'react';
import { Alert } from 'react-native';

import { NO_BREAK_SPACE } from '@/features/library/itemText';
import type { Refusal } from '@/features/offline/replay';
import { SyncContext } from '@/features/offline/useSyncState';

const TITLE = "Une modification n'a pas pu être appliquée";
const PROBLEM = 'urn:hippo:problem:';

/** What a refusal says, by the problem type answered (G6 and the session texts, design D6). */
function messageOf(refusal: Refusal): string {
  if (refusal.kind === 'shopping') {
    return "Un changement de la liste de courses n'a pas pu être appliqué.";
  }
  if (refusal.kind === 'follow' || refusal.kind === 'resume') {
    return followMessageOf(refusal);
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

/** What a gesture on a followed event refused says (news-follow design D13). */
function followMessageOf(refusal: Extract<Refusal, { kind: 'follow' | 'resume' }>): string {
  const colon = `${NO_BREAK_SPACE}:`;
  if (refusal.kind === 'resume') {
    return refusal.problemType === `${PROBLEM}news-limit`
      ? `Une nouvelle n'a pas été reprise${colon} tu en suis déjà 10.`
      : "Une nouvelle n'a pas été reprise.";
  }
  if (refusal.gone === true) {
    return `Une nouvelle n'a pas été suivie${colon} son édition n'est plus disponible.`;
  }
  switch (refusal.problemType) {
    case `${PROBLEM}news-limit`:
      return `Une nouvelle n'a pas été suivie${colon} tu en suis déjà 10.`;
    case `${PROBLEM}ai-refused`:
      return `Une nouvelle n'a pas été suivie${colon} ses médias refusent l'IA.`;
    default:
      return "Une nouvelle n'a pas été suivie.";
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
