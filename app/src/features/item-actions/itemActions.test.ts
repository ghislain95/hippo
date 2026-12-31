// The actions of an item of « À lire » (reading-gestures design D7, D9): one list for the swipes,
// the menu and VoiceOver, its titles and icons those of the fiche's menu.
import { ficheActions } from '@/features/fiche/menu';
import { itemDoneTexts } from '@/features/fiche/texts';
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';

import { actionFor, deleteAction, itemActions, itemActionTexts } from './itemActions';

const item = (overrides: Partial<Item> = {}) => anItem({ title: 'Le Phare du Nord', ...overrides });

/** Left in the middle: its place is kept. */
const LEFT = { read_status: 'in_progress', read_progress: 0.45 } as const;

const shown = (overrides: Partial<Item> = {}) =>
  itemActions(item(overrides)).map(({ key, gesture, title, word, icon, colour, leaves }) => ({
    key,
    gesture,
    title,
    word,
    icon,
    colour,
    leaves,
  }));

describe('The actions of an item', () => {
  test('an item to read and not pinned offers to pin, annotate, mark read and correct', () => {
    expect(shown()).toEqual([
      {
        key: 'pin',
        gesture: 'pin',
        title: 'Épingler',
        word: 'Épingler',
        icon: 'pin',
        colour: 'warning',
        leaves: false,
      },
      {
        key: 'annotate',
        gesture: 'annotate',
        title: 'Annoter',
        word: 'Annoter',
        icon: 'square.and.pencil',
        colour: 'textMuted',
        leaves: false,
      },
      {
        key: 'read',
        gesture: 'read',
        title: 'Marquer comme lu',
        word: 'Lu',
        icon: 'checkmark.circle',
        colour: 'accent',
        leaves: true,
      },
      {
        key: 'correct',
        gesture: 'correct',
        title: 'Corriger…',
        word: 'Corriger',
        icon: 'pencil',
        colour: 'textMuted',
        leaves: false,
      },
    ]);
  });

  test('a pinned item offers to unpin it', () => {
    expect(shown({ is_pinned: true })[0]).toEqual({
      key: 'unpin',
      gesture: 'pin',
      title: 'Ne plus épingler',
      word: 'Ne plus épingler',
      icon: 'pin.slash',
      colour: 'warning',
      leaves: false,
    });
  });

  test('a read item offers to mark it unread, which does not take it out', () => {
    expect(shown({ read_status: 'read' })[2]).toEqual({
      key: 'unread',
      gesture: 'read',
      title: 'Marquer comme non lu',
      word: 'Non lu',
      icon: 'circle',
      colour: 'accent',
      leaves: false,
    });
  });

  test('nor does one opened and left at its very top, which has no place either', () => {
    const opened = shown({ read_status: 'in_progress', read_progress: 0.004 });

    expect(opened.map(({ key }) => key)).toEqual(['pin', 'annotate', 'unread', 'correct']);
    expect(opened[2]).toMatchObject({ key: 'unread', leaves: false });
  });

  test('an item whose place is kept offers to stop resuming it, by no side of the setting', () => {
    const actions = shown(LEFT);

    expect(actions.map(({ key }) => key)).toEqual([
      'pin',
      'annotate',
      'unread',
      'stopResuming',
      'correct',
    ]);
    expect(actions[3]).toEqual({
      key: 'stopResuming',
      gesture: null,
      title: 'Ne plus reprendre',
      word: 'Ne plus reprendre',
      icon: 'xmark.circle',
      colour: 'accent',
      leaves: true,
    });
    // Marked as unread, it leaves « Reprendre la lecture » too.
    expect(actions[2]).toMatchObject({ key: 'unread', gesture: 'read', leaves: true });
  });

  test('titles, icons and order are those of the fiche menu', () => {
    for (const overrides of [{}, { is_pinned: true }, { read_status: 'read' as const }, LEFT]) {
      const fiche = ficheActions({ item: item(overrides), offline: false })
        .filter(({ key }) => ['pin', 'annotate', 'read', 'stopResuming', 'correct'].includes(key))
        .map(({ title, icon }) => ({ title, icon }));
      expect(itemActions(item(overrides)).map(({ title, icon }) => ({ title, icon }))).toEqual(
        fiche,
      );
    }
  });

  test('neither deleting, reanalysing nor retrying is offered, for any item', () => {
    for (const overrides of [
      {},
      { status: 'failed' as const },
      { is_private: true },
      { status: 'queued' as const },
    ]) {
      expect(itemActions(item(overrides)).map(({ gesture }) => gesture)).toEqual([
        'pin',
        'annotate',
        'read',
        'correct',
      ]);
    }
  });
});

describe('The line that deletes', () => {
  test('is the one of the fiche menu, in red, whatever the item', () => {
    const onPress = jest.fn();
    for (const overrides of [{}, { status: 'failed' as const }, { is_private: true }, LEFT]) {
      expect(deleteAction(item(overrides), { offline: false, onPress })).toEqual([
        {
          key: 'delete',
          title: 'Supprimer',
          subtitle: undefined,
          icon: 'trash',
          destructive: true,
          disabled: false,
          onPress,
        },
      ]);
    }
  });

  test('is grey offline, with its reason', () => {
    expect(deleteAction(item(), { offline: true, onPress: jest.fn() })).toEqual([
      expect.objectContaining({ disabled: true, subtitle: 'Disponible avec le réseau' }),
    ]);
  });
});

describe('The action of a side', () => {
  test('is the action of its setting, as the item is', () => {
    const actions = itemActions(item({ is_pinned: true }));

    expect(actionFor(actions, 'read')?.key).toBe('read');
    expect(actionFor(actions, 'pin')?.key).toBe('unpin');
    expect(actionFor(actions, 'annotate')?.key).toBe('annotate');
    expect(actionFor(actions, 'correct')?.key).toBe('correct');
  });

  test('none does nothing', () => {
    expect(actionFor(itemActions(item()), 'none')).toBeNull();
    expect(actionFor(itemActions(item(LEFT)), 'none')).toBeNull();
  });
});

describe('The texts of the actions', () => {
  test('read and pin say what they did', () => {
    expect(itemDoneTexts).toEqual({
      read: 'Lu.',
      unread: 'Non lu.',
      pinned: 'Épinglé.',
      unpinned: 'Plus épinglé.',
      stopped: 'Plus à reprendre.',
      deleted: 'Supprimé.',
    });
  });

  test('the setting names each action as Réglages lists it', () => {
    expect(itemActionTexts.names).toEqual({
      read: 'Lu ou non lu',
      pin: 'Épingler',
      annotate: 'Annoter…',
      correct: 'Corriger…',
    });
  });
});
