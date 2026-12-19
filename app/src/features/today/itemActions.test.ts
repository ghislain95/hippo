// The actions of an item of « À lire » (reading-gestures design D7, D9): one list for the swipes,
// the menu and VoiceOver, its titles and icons those of the fiche's menu.
import { ficheActions } from '@/features/fiche/menu';
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';

import { actionFor, itemActions, itemActionTexts, itemDoneTexts } from './itemActions';

const item = (overrides: Partial<Item> = {}) => anItem({ title: 'Le Phare du Nord', ...overrides });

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
        icon: 'slider.horizontal.3',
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

  test('titles, icons and order are those of the fiche menu', () => {
    for (const overrides of [{}, { is_pinned: true }, { read_status: 'read' as const }]) {
      const fiche = ficheActions({ item: item(overrides), offline: false })
        .filter(({ key }) => ['pin', 'annotate', 'read', 'correct'].includes(key))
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
  });
});

describe('The texts of the actions', () => {
  test('read and pin say what they did', () => {
    expect(itemDoneTexts).toEqual({
      read: 'Lu.',
      unread: 'Non lu.',
      pinned: 'Épinglé.',
      unpinned: 'Plus épinglé.',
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
