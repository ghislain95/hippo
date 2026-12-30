// Where a row changed by its menu leaves the reader (signs-and-gestures design D6, D7): the focus of
// VoiceOver, the scroll, and which rows are drawn again. Every title is fictitious.
import { focused, pressUndo } from '@/features/edition/__fixtures__/edition';
import { following } from '@/features/classification/__fixtures__/followedItem';
import { cancel, move, save } from '@/features/classification/sheet/__fixtures__/filingSheet';
import { aCategory } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { unanswered } from '@/features/today/__fixtures__/reading';
import {
  goBack,
  inLibraryList,
  listedTitles,
  menuLabelsOf,
  press,
  scrollCommands,
  scrollDown,
  settle,
  shownBands,
  typeSearch,
} from '@/testing/renderApp';

import { heldCopy } from './__fixtures__/heldCopy';
import { activate, choose, labelOf, ofTheWeek, rowOf, showList } from './__fixtures__/rows';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const CUISINE = aCategory(3, 'Cuisine');

describe('A row changed by its menu leaves the reader where he is', () => {
  test('A row marked read leaves À lire', async () => {
    await showList({ content: { items: ofTheWeek(3) }, ...unanswered }, { kind: 'toRead' });
    focused();
    scrollCommands();

    await activate('Élément 2', 'Marquer comme lu');

    expect(shownBands()).toEqual([
      { title: 'Cette semaine', count: 2, items: ['Élément 1', 'Élément 3'] },
    ]);
    expect(focused()).toEqual([labelOf('Élément 3')]);
    expect(scrollCommands()).toEqual([]);
  });

  test('The rows unpinned leave Épinglés empty', async () => {
    await showList(
      { content: { items: ofTheWeek(2, { is_pinned: true }) }, ...unanswered },
      { kind: 'pinned' },
    );
    focused();

    await activate('Élément 2', 'Ne plus épingler');
    expect(focused()).toEqual([labelOf('Élément 1')]);

    await activate('Élément 1', 'Ne plus épingler');
    expect(inLibraryList().getByText('Rien ici')).toBeVisible();
    expect(focused()).toEqual([]);
  });

  test('A row pinned goes to its band', async () => {
    await showList({ content: { items: ofTheWeek(3) }, ...unanswered });
    focused();

    await activate('Élément 2', 'Épingler');

    expect(shownBands()).toEqual([
      { title: 'Épinglés', count: 1, items: ['Élément 2'] },
      { title: 'Cette semaine', count: 2, items: ['Élément 1', 'Élément 3'] },
    ]);
    expect(focused()).toEqual([labelOf('Élément 3')]);
  });

  test('A row that stays keeps the focus', async () => {
    await showList({ content: { items: ofTheWeek(3) }, ...unanswered });
    focused();

    await activate('Élément 2', 'Marquer comme lu');

    expect(listedTitles()).toEqual(['Élément 1', 'Élément 2', 'Élément 3']);
    expect(labelOf('Élément 2')).toMatch(/, lu$/);
    expect(focused()).toEqual([]);
  });

  test('Annuler gives the focus back to the row', async () => {
    await showList({ content: { items: ofTheWeek(3) }, ...unanswered }, { kind: 'toRead' });
    await activate('Élément 2', 'Marquer comme lu');
    focused();

    await pressUndo();
    await settle();

    expect(listedTitles()).toEqual(['Élément 1', 'Élément 2', 'Élément 3']);
    expect(focused()).toEqual([labelOf('Élément 2')]);
  });

  test('Annuler pressed before the list was read again gives it back too', async () => {
    const copy = heldCopy();
    await showList(
      { content: { items: ofTheWeek(3) }, openDb: copy.openDb, ...unanswered },
      { kind: 'toRead' },
    );
    focused();

    copy.hold();
    await activate('Élément 2', 'Marquer comme lu');
    await pressUndo();
    copy.release();
    await settle();

    expect(listedTitles()).toEqual(['Élément 1', 'Élément 2', 'Élément 3']);
    expect(focused()).toEqual([labelOf('Élément 2')]);
  });

  test('Annuler pressed once the list is left moves no focus in it', async () => {
    await showList({ content: { items: ofTheWeek(3) }, ...unanswered }, { kind: 'toRead' });
    await activate('Élément 2', 'Marquer comme lu');
    await press(rowOf('Élément 1'));
    await settle();
    focused();

    await pressUndo();
    await settle();
    await goBack();
    await settle();

    expect(listedTitles()).toContain('Élément 2');
    expect(focused()).toEqual([]);
  });

  test('An item filed from À trier gives its place', async () => {
    const items = ofTheWeek(3);
    const app = await showList(
      { content: { categories: [CUISINE], items }, ...following(items[1]!) },
      { kind: 'unsorted' },
    );
    focused();

    await activate('Élément 2', 'Corriger…');
    await move('Cuisine');
    await save();

    expect(app.pathname()).toBe('/list');
    expect(listedTitles()).toEqual(['Élément 1', 'Élément 3']);
    expect(focused()).toEqual([labelOf('Élément 3')]);

    // Its message is the sheet's: its « Annuler » gives the row the focus as the others do.
    await settle();
    await pressUndo();
    await settle();
    expect(listedTitles()).toEqual(['Élément 1', 'Élément 2', 'Élément 3']);
    expect(focused()).toEqual([labelOf('Élément 2')]);
  });

  test('a sheet given up moves no focus, nor does the search that follows', async () => {
    await showList(
      { content: { categories: [CUISINE], items: ofTheWeek(3) }, ...unanswered },
      { kind: 'unsorted' },
    );
    await activate('Élément 2', 'Corriger…');
    await cancel();
    focused();

    await typeSearch('3');
    await settle();

    expect(listedTitles()).toEqual(['Élément 3']);
    expect(focused()).toEqual([]);
  });

  test.each(['Corriger…', 'Annoter'])(
    'the sheet « %s » given up is forgotten: the other iPhone moves no focus later',
    async (action) => {
      const items = ofTheWeek(3);
      const app = await showList({ content: { items }, ...unanswered }, { kind: 'toRead' });
      await activate('Élément 2', action);
      await cancel();
      focused();

      await app.syncs({ items: [{ ...items[1]!, read_status: 'read' }] });

      expect(listedTitles()).toEqual(['Élément 1', 'Élément 3']);
      expect(focused()).toEqual([]);
    },
  );

  test('an item kept in À trier by the sheet is forgotten too', async () => {
    const items = ofTheWeek(3);
    const app = await showList(
      { content: { categories: [CUISINE], items }, ...unanswered },
      { kind: 'unsorted' },
    );
    await activate('Élément 2', 'Corriger…');
    await save();
    expect(app.pathname()).toBe('/list');
    focused();

    await app.syncs({ items: [{ ...items[1]!, category_id: 3 }] });

    expect(listedTitles()).toEqual(['Élément 1', 'Élément 3']);
    expect(focused()).toEqual([]);
  });

  test('a change come before the one asked for does not take its focus', async () => {
    const items = ofTheWeek(3);
    const app = await showList({ content: { items }, ...unanswered }, { kind: 'toRead' });
    const write = app.engine.writeItem.bind(app.engine);
    let free = () => {};
    const held = new Promise<void>((resolve) => {
      free = resolve;
    });
    jest.spyOn(app.engine, 'writeItem').mockImplementationOnce(async (...asked) => {
      await held;
      return write(...asked);
    });
    focused();

    await activate('Élément 2', 'Marquer comme lu');
    await app.syncs({ items: [{ ...items[0]!, title: 'Renommé' }] });
    expect(listedTitles()).toEqual(['Renommé', 'Élément 2', 'Élément 3']);
    expect(focused()).toEqual([]);
    free();
    await settle();

    expect(listedTitles()).toEqual(['Renommé', 'Élément 3']);
    expect(focused()).toEqual([labelOf('Élément 3')]);
  });

  describe('One row changed draws no other', () => {
    /** The rows drawn again by `action` on this one, among the fifty drawn. */
    async function drawnBy(
      title: string,
      action: string,
      scope?: Parameters<typeof showList>[1],
      items = ofTheWeek(50),
    ): Promise<string[]> {
      await showList({ content: { items }, ...unanswered }, scope);
      await scrollDown();
      expect(listedTitles()).toHaveLength(50);
      const before = menuLabelsOf('item-row').length;
      await choose(title, action);
      return menuLabelsOf('item-row').slice(before);
    }

    test('when it stays at its place', async () => {
      expect(await drawnBy('Élément 20', 'Marquer comme lu')).toEqual([labelOf('Élément 20')]);
      expect(labelOf('Élément 20')).toMatch(/, lu$/);
    });

    test('A row gone draws no other', async () => {
      expect(await drawnBy('Élément 2', 'Marquer comme lu', { kind: 'toRead' })).toEqual([]);
      expect(listedTitles()).toHaveLength(49);
    });

    test('when it leaves from the top: the next one takes its corners', async () => {
      expect(await drawnBy('Élément 1', 'Marquer comme lu', { kind: 'toRead' })).toEqual([
        labelOf('Élément 2'),
      ]);
    });

    test('when it goes to another band: the one before it there loses its corners', async () => {
      const [first, ...others] = ofTheWeek(50);
      const items = [{ ...first!, is_pinned: true }, ...others];

      const drawn = await drawnBy('Élément 31', 'Épingler', undefined, items);

      expect(listedTitles().slice(0, 3)).toEqual(['Élément 1', 'Élément 31', 'Élément 2']);
      // The row that folds counts for one until it is gone: the last one drawn goes out of what is, and back.
      expect(new Set(drawn)).toEqual(
        new Set(['Élément 1', 'Élément 31', 'Élément 50'].map(labelOf)),
      );
    });
  });
});
