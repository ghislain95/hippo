import { useSyncSelector } from '@/features/offline/useSyncState';
import { Fold } from '@/ui/motion/Fold';
import { Notice } from '@/ui/Notice';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  /** The `gap` of its parent; the one of a page by default. */
  gap?: number;
};

/** Why everything is copied again, while a full resync runs over a copy (RG-98). */
export function ResyncNotice({ gap }: Props) {
  const theme = useTheme();
  const resyncing = useSyncSelector((state) => state.kind === 'resyncing');

  return (
    <Fold open={resyncing} gap={gap ?? theme.spacing.lg}>
      <Notice text="La copie locale ne correspond plus au serveur (sauvegarde restaurée ou plus de 30 jours sans synchro). Hippo la recopie en entier." />
    </Fold>
  );
}
