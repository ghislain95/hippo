import type { components } from '@/api/schema.gen';
import { isRead, placeKept } from '@/features/offline/reading';
import type { IconName } from '@/ui/Icon';

import { menuTexts } from './texts';

type Item = components['schemas']['Item'];

export type FicheActionKey =
  | 'pin'
  | 'annotate'
  | 'note'
  | 'read'
  | 'stopResuming'
  | 'title'
  | 'passage'
  | 'correct'
  | 'retry'
  | 'analyze'
  | 'delete';

/** An action of the fiche's « ⋯ » menu; `FicheMenu` gives it its handler. */
export type FicheAction = {
  key: FicheActionKey;
  title: string;
  subtitle: string | null;
  icon: IconName;
  destructive: boolean;
  disabled: boolean;
};

type MenuInput = {
  item: Pick<
    Item,
    'kind' | 'status' | 'is_private' | 'is_pinned' | 'read_status' | 'read_progress'
  >;
  /** The sync state is « offline ». */
  offline: boolean;
  /** Its fiche has a passage to change (RG-164). */
  passages?: boolean;
};

/**
 * The ordered actions of the fiche's menu (design D13): every write of RG-102 always, enabled
 * offline, « Ne plus reprendre » while there is a place to go back to (RG-75, fiche-read design D7);
 * the reanalyses only for an analysed public item (RG-12, RG-14, RG-33, RG-36); the
 * actions that need the network greyed offline with their reason. Decides nothing else.
 */
export function ficheActions({ item, offline, passages = false }: MenuInput): FicheAction[] {
  const action = (
    key: FicheActionKey,
    title: string,
    icon: IconName,
    options: { subtitle?: string; destructive?: boolean; network?: boolean } = {},
  ): FicheAction => {
    const greyed = options.network === true && offline;
    return {
      key,
      title,
      subtitle: greyed ? menuTexts.needsNetwork : (options.subtitle ?? null),
      icon,
      destructive: options.destructive ?? false,
      disabled: greyed,
    };
  };
  const actions = [
    item.is_pinned
      ? action('pin', menuTexts.unpin, 'pin.slash')
      : action('pin', menuTexts.pin, 'pin'),
    action('annotate', menuTexts.annotate, 'square.and.pencil'),
    action('note', item.kind === 'note' ? menuTexts.noteText : menuTexts.note, 'note.text'),
    isRead(item)
      ? action('read', menuTexts.markUnread, 'circle')
      : action('read', menuTexts.markRead, 'checkmark.circle'),
    ...(placeKept(item) ? [action('stopResuming', menuTexts.stopResuming, 'xmark.circle')] : []),
    action('title', menuTexts.title, 'character.cursor.ibeam'),
    ...(passages ? [action('passage', menuTexts.passage, 'pencil.line')] : []),
    action('correct', menuTexts.correct, 'pencil'),
  ];
  if (item.status === 'analyzed' && !item.is_private) {
    actions.push(
      action('retry', menuTexts.retry, 'moon', {
        subtitle: menuTexts.retrySubtitle,
        network: true,
      }),
      action('analyze', menuTexts.analyze, 'bolt', {
        subtitle: menuTexts.analyzeSubtitle,
        network: true,
      }),
    );
  }
  actions.push(action('delete', menuTexts.delete, 'trash', { destructive: true, network: true }));
  return actions;
}
