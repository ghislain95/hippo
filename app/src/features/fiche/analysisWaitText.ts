import type { AlertText } from '@/features/classification/problems';

/** An analysis not asked, a change of its item having not reached the server (RG-102). */
export const changesNotSentText: AlertText = {
  title: 'Tes modifications ne sont pas encore arrivées au serveur.',
  message: 'Réessaie dans un instant.',
};
