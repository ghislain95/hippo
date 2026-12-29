import { anItem, genericFiche, type Item } from '@/features/offline/__fixtures__/builders';

import { ficheActions } from './menu';

const item = (overrides: Partial<Item> = {}) =>
  anItem({ status: 'analyzed', fiche: genericFiche('Résumé.'), ...overrides });

const keys = (overrides: Partial<Item>, offline = false) =>
  ficheActions({ item: item(overrides), offline }).map((action) => action.key);

const ALL = ['pin', 'annotate', 'note', 'read', 'title', 'correct', 'retry', 'analyze', 'delete'];
const WITHOUT_ANALYSIS = ['pin', 'annotate', 'note', 'read', 'title', 'correct', 'delete'];

describe('ficheActions, the menu of a fiche (design D13)', () => {
  test('an analysed public item offers every action, in order, with its texts', () => {
    expect(ficheActions({ item: item(), offline: false })).toEqual([
      {
        key: 'pin',
        title: 'Épingler',
        subtitle: null,
        icon: 'pin',
        destructive: false,
        disabled: false,
      },
      {
        key: 'annotate',
        title: 'Annoter',
        subtitle: null,
        icon: 'square.and.pencil',
        destructive: false,
        disabled: false,
      },
      {
        key: 'note',
        title: 'Ma note',
        subtitle: null,
        icon: 'note.text',
        destructive: false,
        disabled: false,
      },
      {
        key: 'read',
        title: 'Marquer comme lu',
        subtitle: null,
        icon: 'checkmark.circle',
        destructive: false,
        disabled: false,
      },
      {
        key: 'title',
        title: 'Modifier le titre',
        subtitle: null,
        icon: 'character.cursor.ibeam',
        destructive: false,
        disabled: false,
      },
      {
        key: 'correct',
        title: 'Corriger…',
        subtitle: null,
        icon: 'pencil',
        destructive: false,
        disabled: false,
      },
      {
        key: 'retry',
        title: 'Réanalyser cette nuit',
        subtitle: 'Tarif du batch',
        icon: 'moon',
        destructive: false,
        disabled: false,
      },
      {
        key: 'analyze',
        title: 'Réanalyser maintenant',
        subtitle: 'Plein tarif',
        icon: 'bolt',
        destructive: false,
        disabled: false,
      },
      {
        key: 'delete',
        title: 'Supprimer',
        subtitle: null,
        icon: 'trash',
        destructive: true,
        disabled: false,
      },
    ]);
  });

  test('a fiche with a passage offers to change one, right after its title', () => {
    const actions = ficheActions({ item: item(), offline: true, passages: true });
    const at = actions.findIndex(({ key }) => key === 'passage');
    expect(actions[at - 1]!.key).toBe('title');
    expect(actions[at]).toEqual({
      key: 'passage',
      title: 'Modifier un passage',
      subtitle: null,
      icon: 'pencil.line',
      destructive: false,
      disabled: false,
    });
  });

  test('a pinned item offers to unpin it', () => {
    const [pin] = ficheActions({ item: item({ is_pinned: true }), offline: false });
    expect(pin).toMatchObject({ key: 'pin', title: 'Ne plus épingler', icon: 'pin.slash' });
  });

  test.each([
    ['link', 'Ma note'],
    ['image', 'Ma note'],
    ['note', 'Le texte de la note'],
  ] as const)('the note of an item of kind %s is « %s »', (kind, title) => {
    const note = ficheActions({ item: item({ kind }), offline: false }).find(
      (action) => action.key === 'note',
    );
    expect(note?.title).toBe(title);
  });

  test.each([
    ['to_read', 'Marquer comme lu'],
    // Opened, however far: read.
    ['in_progress', 'Marquer comme non lu'],
    ['read', 'Marquer comme non lu'],
  ] as const)('an item %s offers « %s »', (readStatus, title) => {
    const read = ficheActions({ item: item({ read_status: readStatus }), offline: false }).find(
      (action) => action.key === 'read',
    );
    expect(read?.title).toBe(title);
  });

  test('« Ne plus reprendre » comes right after the reading, while a place is kept only', () => {
    const left = { read_status: 'in_progress', read_progress: 0.4 } as const;

    expect(keys(left)).toEqual([
      'pin',
      'annotate',
      'note',
      'read',
      'stopResuming',
      'title',
      'correct',
      'retry',
      'analyze',
      'delete',
    ]);
    // A write of RG-102: offline too.
    expect(ficheActions({ item: item(left), offline: true })[4]).toEqual({
      key: 'stopResuming',
      title: 'Ne plus reprendre',
      subtitle: null,
      icon: 'xmark.circle',
      destructive: false,
      disabled: false,
    });
    for (const none of [
      { read_status: 'to_read' },
      { read_status: 'in_progress', read_progress: 0.004 },
      { read_status: 'read', read_progress: 0.4 },
    ] as const) {
      expect(keys(none)).toEqual(ALL);
    }
  });

  test.each([
    ['analyzed', ALL],
    ['queued', WITHOUT_ANALYSIS],
    ['extracted', WITHOUT_ANALYSIS],
    ['submitted', WITHOUT_ANALYSIS],
    ['failed', WITHOUT_ANALYSIS],
  ] as const)('an item at %s offers its actions', (status, expected) => {
    expect(keys({ status })).toEqual(expected);
  });

  test('a private item offers no analysis', () => {
    expect(keys({ is_private: true })).toEqual(WITHOUT_ANALYSIS);
  });

  test('an item without fiche offers the same gestures', () => {
    expect(keys({ status: 'extracted', fiche: undefined })).toEqual(WITHOUT_ANALYSIS);
  });

  test('offline the network actions are greyed with their reason, the writes stay', () => {
    const actions = ficheActions({ item: item(), offline: true });
    expect(actions.map((action) => [action.key, action.disabled, action.subtitle])).toEqual([
      ['pin', false, null],
      ['annotate', false, null],
      ['note', false, null],
      ['read', false, null],
      ['title', false, null],
      ['correct', false, null],
      ['retry', true, 'Disponible avec le réseau'],
      ['analyze', true, 'Disponible avec le réseau'],
      ['delete', true, 'Disponible avec le réseau'],
    ]);
  });
});
