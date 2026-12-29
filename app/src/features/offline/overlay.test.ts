import type { components } from '@/api/schema.gen';
import {
  aComparison,
  anItem,
  aPassage,
  aSearch,
  beforePassages,
  type Item,
  type Passage,
} from '@/features/offline/__fixtures__/builders';
import type { QueuedWrite } from '@/features/offline/queue/WriteQueue';

import { overlayItem } from './overlay';

type ItemPatch = components['schemas']['ItemPatch'];

const FICHE_AT = '2026-11-20T03:00:00Z';
const OTHER_FICHE_AT = '2026-12-01T03:00:00Z';
const WRITTEN = Date.parse('2026-12-02T09:00:00Z');
const writtenAt = new Date(WRITTEN).toISOString();

let seq = 0;
function write(item: Item, partial: Partial<QueuedWrite> & Pick<QueuedWrite, 'kind' | 'body'>) {
  seq += 1;
  return {
    seq,
    itemId: item.id,
    analyzedAt: null,
    writtenMs: WRITTEN,
    acceptedMs: null,
    ...partial,
  } as QueuedWrite;
}

const TAGS = new Map([
  ['go', 1],
  ['java', 2],
]);

describe('overlayItem, the item as the copy shows it (design D5)', () => {
  const item = anItem({
    category_id: 1,
    content_type: 'tech_article',
    tag_ids: [2],
    analyzed_at: FICHE_AT,
  });

  test('without writes the item is shown as the server answered it', () => {
    expect(overlayItem(item, [], TAGS)).toEqual({ shown: item, extraTagNames: [] });
  });

  test('each kind of field write is applied', () => {
    const { shown } = overlayItem(
      item,
      [
        write(item, { kind: 'pin', body: { is_pinned: true } }),
        write(item, { kind: 'annotations', body: { annotations: 'À relire.' } }),
        write(item, { kind: 'category', body: { category_id: null } }),
        write(item, { kind: 'content_type', body: { content_type: 'tutorial' } }),
        write(item, { kind: 'tags', body: { tags: ['java', 'go'] } }),
        write(item, {
          kind: 'user_note',
          body: { user_note: 'Cherche le prix.', user_note_bases: [null] },
        }),
      ],
      TAGS,
    );

    expect(shown).toEqual({
      ...item,
      user_note: 'Cherche le prix.',
      is_pinned: true,
      annotations: 'À relire.',
      category_id: null,
      content_type: 'tutorial',
      tag_ids: [2, 1],
    });
  });

  test('a note cleared is shown as none', () => {
    const noted = { ...item, user_note: 'À lire.' };
    const { shown } = overlayItem(
      noted,
      [
        write(noted, {
          kind: 'user_note',
          body: { user_note: null, user_note_bases: ['À lire.'] },
        }),
      ],
      TAGS,
    );

    expect(shown).toEqual({ ...noted, user_note: null });
  });

  // « Noté par toi : » must not say what he has just erased (RG-145, RG-155): the server decides on
  // what the addition says once it has the note, the copy only on how the new note starts.
  describe('what the note added leaves with it', () => {
    const added = { user_note: 'Fictor, déjà testé.', note_added: 'Tu as déjà testé Fictor.' };
    const noteAdded = (user_note: string | null, acceptedMs: number | null = null) => {
      const noted = { ...item, ...added };
      const body = { user_note };
      return overlayItem(noted, [write(noted, { kind: 'user_note', body, acceptedMs })], TAGS).shown
        .note_added;
    };

    test.each<[string, string | null, string | null]>([
      ['the note cleared', null, null],
      ['another note', 'À lire ce soir.', null],
      ['a word taken away', 'Fictor.', null],
      ['a word added inside', 'Fictor, pas déjà testé.', null],
      [
        'the former note, whole, then more',
        `${added.user_note} Cherche le prix.`,
        added.note_added,
      ],
      ['a word made longer', `${added.user_note}2`, null],
      ['more before it', `Pas ${added.user_note}`, null],
      ['the same note', added.user_note, added.note_added],
    ])('%s', (_what, note, expected) => {
      expect(noteAdded(note)).toBe(expected);
      // Accepted, but not brought back by a sync yet.
      expect(noteAdded(note, 5)).toBe(expected);
    });

    test('the former note is the one of the server, whatever is written in turn', () => {
      const noted = { ...item, ...added };
      const writes = [null, `${added.user_note} Cherche.`].map((user_note) =>
        write(noted, { kind: 'user_note', body: { user_note } }),
      );

      expect(overlayItem(noted, writes, TAGS).shown.note_added).toBe(added.note_added);
    });

    test('without a change of the note it stays', () => {
      const noted = { ...item, ...added };
      const writes = [write(noted, { kind: 'pin', body: { is_pinned: true } })];

      expect(overlayItem(noted, writes, TAGS).shown.note_added).toBe(added.note_added);
    });
  });

  // The server cancels them with the note (RG-158); an answer stays until « Retirer ».
  describe('A note cleared takes its requests without answer with it', () => {
    const waiting = aSearch({ state: 'waiting', asked: 'Quel est le prix ?', answer: null });
    const answered = aComparison([]);
    const again = { ...answered, state: 'waiting', asked: 'Dicto' } as const;
    const requestsWith = (...notes: (string | null)[]) => {
      const noted = { ...item, user_note: 'Cherche le prix.', requests: [waiting, again] };
      const writes = notes.map((user_note) =>
        write(noted, { kind: 'user_note', body: { user_note } }),
      );
      return overlayItem(noted, writes, TAGS).shown.requests;
    };

    test('the answer stays, as it was given', () => {
      expect(requestsWith(null)).toEqual([answered]);
    });

    test('another note keeps them: only the server knows what it still asks', () => {
      expect(requestsWith('Autre chose.')).toEqual([waiting, again]);
      expect(requestsWith(null, 'Autre chose.')).toEqual([waiting, again]);
    });

    test('an item of an older server has none', () => {
      const { requests: _, ...older } = item;
      const writes = [write(item, { kind: 'user_note', body: { user_note: null } })];

      expect(overlayItem(older as Item, writes, TAGS).shown).not.toHaveProperty('requests');
    });
  });

  // As `PATCH title` does (item-title design D2): « Modifié par toi » and « Remettre » are right before the sync.
  describe('a title of the user', () => {
    const HIPPO = 'Pain sans pétrissage';
    const MINE = 'Le pain du dimanche';
    const own = { title: MINE, given_title: HIPPO, user_edited: ['tags', 'title'] as const };
    const titled = (from: Partial<Item>, ...titles: (string | null)[]) => {
      const before = anItem({ title: HIPPO, user_edited: ['tags'], ...from });
      const writes = titles.map((title) => write(before, { kind: 'title', body: { title } }));
      const { title, given_title, user_edited } = overlayItem(before, writes, TAGS).shown;
      return { title, given_title, user_edited };
    };
    const hippos = { title: HIPPO, given_title: null, user_edited: ['tags'] };

    test.each<[string, Partial<Item>, (string | null)[], object]>([
      ['a first one keeps the one of Hippo', {}, [MINE], own],
      ['a second one keeps it still', {}, ['Un essai', MINE], own],
      [
        'a second one, the first being on the server',
        { ...own, title: 'Un essai' } as never,
        [MINE],
        own,
      ],
      ['put back', own as never, [null], hippos],
      ['put back before anything was sent', {}, [MINE, null], hippos],
      ['the one of Hippo written again', own as never, [HIPPO], hippos],
      ['the same one again', own as never, [MINE], own],
      ['the one of Hippo, never changed', {}, [HIPPO], hippos],
      ['nothing to put back', {}, [null], hippos],
    ])('%s', (_what, from, titles, expected) => {
      expect(titled(from, ...titles)).toEqual(expected);
    });

    test('the title of Hippo put back is the last one he gave', () => {
      const again = { ...own, given_title: 'Pain au levain' } as never;

      expect(titled(again, null).title).toBe('Pain au levain');
      expect(titled(again, 'Samedi').given_title).toBe('Pain au levain');
    });

    // The one Hippo read on a page may hold several spaces, that nobody sees (`planTitle` of the server).
    test('a title is compared word for word, and the one of Hippo comes back as he wrote it', () => {
      const SPACED = 'Pain  sans\u00a0 pétrissage ';
      const spaced = { title: SPACED, given_title: null, user_edited: ['tags'] };

      expect(titled({ title: SPACED }, HIPPO)).toEqual(spaced);
      expect(titled({ ...own, given_title: SPACED } as never, HIPPO)).toEqual(spaced);
      expect(titled({ ...own, title: 'Le  pain du dimanche' } as never, MINE)).toEqual({
        ...own,
        title: 'Le  pain du dimanche',
      });
    });

    test('an item an older server answered says nothing of its title', () => {
      const { given_title: _, ...older } = anItem({ title: HIPPO });
      const shown = (title: string | null) =>
        overlayItem(older as Item, [write(older as Item, { kind: 'title', body: { title } })], TAGS)
          .shown;

      expect(shown(MINE)).toMatchObject({ title: MINE, given_title: HIPPO });
      expect(shown(null)).toEqual(older);
    });
  });

  // As `planPassages` does (backend/internal/store/passages.go, fiche-passages design D4).
  describe('the passages of the user', () => {
    const [one, two] = ['Un.', 'Deux.'].map((text, index) =>
      aPassage(item, { path: `steps/${index}`, text }, `${text} De lui.`),
    ) as [Passage, Passage];
    const after = (passages: Passage[], ...bodies: ItemPatch[]) => {
      const held = { ...item, passages };
      const writes = bodies.map((body) => write(held, { kind: 'passage', body }));
      return overlayItem(held, writes, TAGS).shown.passages;
    };

    test('one more is the last, one of the same id takes its place and becomes the last', () => {
      expect(after([one], { passage: two })).toEqual([one, two]);
      const again = { ...one, text: 'Autrement.' };
      expect(after([one, two], { passage: again })).toEqual([two, again]);
    });

    test('the same one again changes nothing, its place in the list included', () => {
      expect(after([one, two], { passage: { ...one } })).toEqual([one, two]);
      const elsewhere = { ...one, analyzed_at: '2026-11-20T04:00:00+01:00' };
      expect(after([one, two], { passage: elsewhere })).toEqual([one, two]);
    });

    test('the text of Hippo written again removes it, whatever its edges', () => {
      const back = { ...one, hippo_text: 'Un.\n', text: 'Un.' };
      expect(after([one, two], { passage: back })).toEqual([two]);
      expect(after([two], { passage: back })).toEqual([two]);
      const annotated = { ...back, change: 'annotated' as const };
      expect(after([], { passage: annotated })).toEqual([annotated]);
    });

    test('an ingredient says what Hippo says with its quantity only', () => {
      const flour = { path: 'ingredients/0', text: 'farine', quantity: '500 g' };
      const less = aPassage(item, flour, 'farine', { quantity: '450 g' });
      const none = aPassage(item, flour, 'farine', { quantity: null });
      const same = aPassage(item, flour, 'farine', { quantity: '500 g' });
      expect(after([], { passage: less }, { passage: none }, { passage: same })).toEqual([
        less,
        none,
      ]);
    });

    test('a removal written on a fiche replaced meanwhile is not kept, a text is', () => {
      const former = { analyzed_at: OTHER_FICHE_AT };
      const removed = aPassage(item, { path: 'steps/0', text: 'Un.' }, null, { change: 'removed' });
      expect(after([], { passage: removed })).toEqual([removed]);
      expect(after([one], { passage: { ...removed, ...former } })).toEqual([one]);
      expect(after([], { passage: { ...one, ...former } })).toEqual([{ ...one, ...former }]);
    });

    test('a removal by id comes first, an unknown one changes nothing', () => {
      expect(after([one, two], { removed_passage: one.id })).toEqual([two]);
      expect(after([two], { removed_passage: one.id })).toEqual([two]);
      const again = { ...one, text: 'Autrement.' };
      expect(after([one, two], { removed_passage: one.id, passage: again })).toEqual([two, again]);
      expect(after([one, two], { removed_passage: one.id, passage: two })).toEqual([two]);
    });

    test('a removal and the same record again, word for word, change nothing', () => {
      const body = { removed_passage: one.id, passage: { ...one } };
      expect(after([one, two], body)).toEqual([one, two]);
    });

    test('nothing else of the item changes, nor the one of the server', () => {
      const held = { ...item, passages: [one] };
      const { shown } = overlayItem(
        held,
        [write(held, { kind: 'passage', body: { passage: two } })],
        TAGS,
      );

      expect(shown).toEqual({ ...held, passages: [one, two] });
      expect(held.passages).toEqual([one]);
    });

    test('an item an older server answered takes them too', () => {
      const older = beforePassages(item);
      const shown = (body: ItemPatch) =>
        overlayItem(older, [write(older, { kind: 'passage', body })], TAGS).shown;

      expect(shown({ passage: one }).passages).toEqual([one]);
      expect(shown({ removed_passage: one.id }).passages).toEqual([]);
      expect(overlayItem(older, [], TAGS).shown).toEqual(older);
    });
  });

  test.each<[string, Partial<Item>, ItemPatch, [number | null, number[]]]>([
    ['the main one and the others', {}, { category_id: 4, secondary_category_ids: [3] }, [4, [3]]],
    [
      'another main one, without any other',
      {},
      { category_id: 9, secondary_category_ids: [] },
      [9, []],
    ],
    [
      'À trier takes it out of all of them',
      {},
      { category_id: null, secondary_category_ids: [] },
      [null, []],
    ],
    // Written by an app older than the other categories.
    ['the main one alone keeps the others', {}, { category_id: 9 }, [9, [2, 3]]],
    ['the main one alone, that was another one', {}, { category_id: 2 }, [2, [3]]],
    ['À trier alone', {}, { category_id: null }, [null, []]],
    [
      'an item an older server answered, without the member',
      { secondary_category_ids: undefined },
      { category_id: 9 },
      [9, []],
    ],
  ])('a write of the categories: %s', (_name, overrides, body, [main, others]) => {
    const filed = anItem({ category_id: 1, secondary_category_ids: [2, 3], ...overrides });

    const { shown } = overlayItem(filed, [write(filed, { kind: 'category', body })], TAGS);

    expect([shown.category_id, shown.secondary_category_ids]).toEqual([main, others]);
  });

  test('a forced Non lu resets the reading', () => {
    const read = anItem({
      read_status: 'read',
      read_progress: 1,
      read_at: '2026-11-01T09:00:00Z',
      read_progress_at: '2026-11-01T09:00:00Z',
    });
    const { shown } = overlayItem(
      read,
      [write(read, { kind: 'unread', body: { read_status: 'to_read' } })],
      TAGS,
    );

    expect(shown).toMatchObject({
      read_status: 'to_read',
      read_progress: 0,
      read_at: null,
      read_progress_at: null,
    });
  });

  test('a position of the fiche shown is applied as RG-75 says, dated when written', () => {
    const { shown } = overlayItem(
      item,
      [write(item, { kind: 'reading', body: { read_progress: 0.4 }, analyzedAt: FICHE_AT })],
      TAGS,
    );

    expect(shown).toMatchObject({
      read_status: 'in_progress',
      read_progress: 0.4,
      read_at: null,
      read_progress_at: writtenAt,
    });
  });

  test('a forced Lu with a position is read at that position', () => {
    const { shown } = overlayItem(
      item,
      [
        write(item, {
          kind: 'reading',
          body: { read_status: 'read', read_progress: 0.3 },
          analyzedAt: FICHE_AT,
        }),
      ],
      TAGS,
    );

    expect(shown).toMatchObject({ read_status: 'read', read_progress: 0.3, read_at: writtenAt });
  });

  test('a position of another analysis date is ignored, a forced Lu with it is not', () => {
    const position = overlayItem(
      item,
      [write(item, { kind: 'reading', body: { read_progress: 0.6 }, analyzedAt: OTHER_FICHE_AT })],
      TAGS,
    ).shown;
    const forced = overlayItem(
      item,
      [
        write(item, {
          kind: 'reading',
          body: { read_status: 'read', read_progress: 0.6 },
          analyzedAt: OTHER_FICHE_AT,
        }),
      ],
      TAGS,
    ).shown;

    expect(position).toEqual(item);
    expect(forced).toMatchObject({ read_status: 'read', read_progress: 0 });
  });

  test('the writes are applied in seq order, whatever the order given', () => {
    const first = write(item, { kind: 'unread', body: { read_status: 'to_read' } });
    const second = write(item, {
      kind: 'reading',
      body: { read_progress: 0.5 },
      analyzedAt: FICHE_AT,
    });
    const read = { ...item, read_status: 'read' as const, read_progress: 1 };

    const { shown } = overlayItem(read, [second, first], TAGS);

    expect(shown).toMatchObject({ read_status: 'in_progress', read_progress: 0.5 });
  });

  test('a tag name without tag in the copy is kept apart', () => {
    const { shown, extraTagNames } = overlayItem(
      item,
      [write(item, { kind: 'tags', body: { tags: ['java', 'zanzibar'] } })],
      TAGS,
    );

    expect(shown.tag_ids).toEqual([2]);
    expect(extraTagNames).toEqual(['zanzibar']);
  });

  test('an accepted write is applied as a pending one', () => {
    const { shown } = overlayItem(
      item,
      [write(item, { kind: 'pin', body: { is_pinned: true }, acceptedMs: WRITTEN + 1 })],
      TAGS,
    );

    expect(shown.is_pinned).toBe(true);
  });

  test("another item's writes are ignored", () => {
    const other = anItem();
    const { shown } = overlayItem(
      item,
      [write(other, { kind: 'pin', body: { is_pinned: true } })],
      TAGS,
    );

    expect(shown).toEqual(item);
  });
});
