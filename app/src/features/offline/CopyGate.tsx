import type { CopyGateState } from '@/features/offline/useCopyGate';
import { useRequestSync } from '@/features/offline/useSyncState';
import { Button } from '@/ui/Button';
import type { IconName } from '@/ui/Icon';
import { stateIcons } from '@/ui/stateIcons';
import { StateMessage } from '@/ui/StateMessage';

type Props = {
  gate: Exclude<CopyGateState, 'content'>;
};

type Message = { icon?: IconName; title: string; text: string; retry: boolean };

/** Why there is no copy yet; a list never received says it with the same icon and text. */
export const gateMessages: Record<Exclude<CopyGateState, 'content' | 'blank'>, Message> = {
  firstSync: {
    title: 'Première synchronisation',
    text: "Hippo copie ta bibliothèque sur l'iPhone pour la lire hors ligne.",
    retry: false,
  },
  offline: {
    icon: stateIcons.noAnswer,
    title: 'Serveur injoignable',
    text: "Rien n'est encore copié sur l'iPhone. Vérifie que Tailscale est actif, puis réessaie.",
    retry: true,
  },
  tokenRefused: {
    icon: stateIcons.tokenRefused,
    title: 'Accès refusé',
    text: "Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli.",
    retry: true,
  },
  failed: {
    icon: stateIcons.failed,
    title: 'Synchronisation en échec',
    text: "Hippo n'a pas pu copier ta bibliothèque.",
    retry: true,
  },
  // The engine keeps an unavailable copy so until the app is launched again: no « Réessayer ».
  unavailable: {
    icon: stateIcons.failed,
    title: 'Copie locale indisponible',
    text: "Ferme puis rouvre l'appli.",
    retry: false,
  },
};

/** What a screen of the copy shows instead of its content (library design D5). */
export function CopyGate({ gate }: Props) {
  const requestSync = useRequestSync();

  if (gate === 'blank') {
    return null;
  }
  const { icon, title, text, retry } = gateMessages[gate];
  return (
    <StateMessage icon={icon} title={title} text={text}>
      {retry ? <Button label="Réessayer" onPress={() => void requestSync()} /> : null}
    </StateMessage>
  );
}
