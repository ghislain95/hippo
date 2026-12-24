import type { CaptureToSend } from '@/features/offline/captures';
import type { IconName } from '@/ui/Icon';

/** The icon of each form of a capture: the same in the sheet and in « À envoyer ». */
export const kindIcons: Record<CaptureToSend['kind'], IconName> = {
  link: 'link',
  image: 'photo',
  note: 'note.text',
};
