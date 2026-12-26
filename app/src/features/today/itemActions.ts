// What can be done to an item of « À lire » (reading-gestures design D7, D9, RG-137): one list,
// which the swipes, the long-press menu and VoiceOver all read. Its titles and icons are those of
// the fiche's menu (`ficheActions`), in its order; never a deletion, a reanalysis nor a retry
// (RG-79, RG-102). Pure.
import type { components } from '@/api/schema.gen';
import { ficheActions, type FicheAction } from '@/features/fiche/menu';
import { menuTexts } from '@/features/fiche/texts';
import type { ItemGestureAction } from '@/features/offline/useGestures';
import type { SwipeAction } from '@/ui/SwipeRow';

type ItemSummary = components['schemas']['ItemSummary'];

/** What a side can be set to, but `none`. */
export type ItemGesture = Exclude<ItemGestureAction, 'none'>;

export type ItemActionKey = 'read' | 'unread' | 'pin' | 'unpin' | 'annotate' | 'correct';

/** Its word, icon and colour show under the card while it is swiped; « Lu » takes it out. */
export type ItemAction = SwipeAction & {
  key: ItemActionKey;
  /** The setting of a side that does it. */
  gesture: ItemGesture;
  /** In the menu and among the actions of VoiceOver: the fiche menu's. */
  title: string;
  colour: 'accent' | 'warning' | 'textMuted';
};

const readWord = 'Lu';
const unreadWord = 'Non lu';

export const itemActionTexts = {
  /** The first action of the long-press menu. */
  open: 'Ouvrir',
  readWord,
  unreadWord,
  pinWord: menuTexts.pin,
  unpinWord: menuTexts.unpin,
  annotateWord: menuTexts.annotate,
  correctWord: 'Corriger',
  /**
   * The name of what a side set to it does, in Réglages (RG-137): the fiche's menu, with an
   * ellipsis on the two that open a sheet (Ghislain's list, design D5, D9).
   */
  names: {
    read: `${readWord} ou ${unreadWord.toLowerCase()}`,
    pin: menuTexts.pin,
    annotate: `${menuTexts.annotate}…`,
    correct: menuTexts.correct,
  } satisfies Record<ItemGesture, string>,
} as const;

/** What « Lu » and « Épingler », or their opposite, say they did (item-gestures). */
export const itemDoneTexts = {
  read: 'Lu.',
  unread: 'Non lu.',
  pinned: 'Épinglé.',
  unpinned: 'Plus épinglé.',
} as const;

type ActionItem = Pick<ItemSummary, 'kind' | 'status' | 'is_private' | 'is_pinned' | 'read_status'>;

/**
 * The actions of an item, in the order of the fiche's menu: pin or unpin, annotate, mark read or
 * unread, correct. Only an item made read leaves « À lire ».
 */
export function itemActions(item: ActionItem): ItemAction[] {
  const pinned = item.is_pinned;
  const read = item.read_status === 'read';
  return ficheActions({ item, offline: false }).flatMap((action): ItemAction[] => {
    switch (action.key) {
      case 'pin':
        return [
          from(action, {
            key: pinned ? 'unpin' : 'pin',
            gesture: 'pin',
            word: pinned ? itemActionTexts.unpinWord : itemActionTexts.pinWord,
            colour: 'warning',
            leaves: false,
          }),
        ];
      case 'annotate':
        return [
          from(action, {
            key: 'annotate',
            gesture: 'annotate',
            word: itemActionTexts.annotateWord,
            colour: 'textMuted',
            leaves: false,
          }),
        ];
      case 'read':
        return [
          from(action, {
            key: read ? 'unread' : 'read',
            gesture: 'read',
            word: read ? itemActionTexts.unreadWord : itemActionTexts.readWord,
            colour: 'accent',
            // An item made read is no longer « À lire » (RG-100).
            leaves: !read,
          }),
        ];
      case 'correct':
        return [
          from(action, {
            key: 'correct',
            gesture: 'correct',
            word: itemActionTexts.correctWord,
            colour: 'textMuted',
            leaves: false,
          }),
        ];
      // The note is changed from the fiche alone (RG-03).
      case 'note':
      case 'retry':
      case 'analyze':
      case 'delete':
        return [];
    }
  });
}

/** The action a side set to `gesture` does; null for `none`. */
export function actionFor(
  actions: readonly ItemAction[],
  gesture: ItemGestureAction,
): ItemAction | null {
  return gesture === 'none' ? null : (actions.find((action) => action.gesture === gesture) ?? null);
}

function from(action: FicheAction, own: Omit<ItemAction, 'title' | 'icon'>): ItemAction {
  return { ...own, title: action.title, icon: action.icon };
}
