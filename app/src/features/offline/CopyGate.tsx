import type { CopyGateState } from '@/features/offline/useCopyGate';
import { useRequestSync } from '@/features/offline/useSyncState';
import { Button } from '@/ui/Button';
import type { IconName } from '@/ui/Icon';
import { StateMessage } from '@/ui/StateMessage';

type Props = {
  gate: Exclude<CopyGateState, 'content'>;
};

type Message = { icon?: IconName; title: string; text: string; retry: boolean };

const messages: Record<Exclude<CopyGateState, 'content' | 'blank'>, Message> = {
  firstSync: {
    title: 'Première synchronisation',
    text: "Hippo copie ta bibliothèque sur l'iPhone pour la lire hors ligne.",
    retry: false,
  },
  offline: {
    icon: 'icloud.slash',
    title: 'Serveur injoignable',
    text: "Rien n'est encore copié sur l'iPhone. Vérifie que Tailscale est actif, puis réessaie.",
    retry: true,
  },
  tokenRefused: {
    icon: 'key',
    title: 'Accès refusé',
    text: "Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli.",
    retry: true,
  },
  failed: {
    icon: 'exclamationmark.triangle',
    title: 'Synchronisation en échec',
    text: "Hippo n'a pas pu copier ta bibliothèque.",
    retry: true,
  },
  // The engine keeps an unavailable copy so until the app is launched again: no « Réessayer ».
  unavailable: {
    icon: 'exclamationmark.triangle',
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
  const { icon, title, text, retry } = messages[gate];
  return (
    <StateMessage icon={icon} title={title} text={text}>
      {retry ? <Button label="Réessayer" onPress={() => void requestSync()} /> : null}
    </StateMessage>
  );
}
