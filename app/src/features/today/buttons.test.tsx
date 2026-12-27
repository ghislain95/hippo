// The buttons under the pile of « À lire » (item-gestures, today-pile design D4), on the app's
// real routes, a real copy and a real queue; every title is fictitious.
import { fireEvent, within } from 'expo-router/testing-library';
import { AccessibilityInfo, useColorScheme } from 'react-native';

import { pressUndo, toastText } from '@/features/edition/__fixtures__/edition';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import type { ItemGestureAction } from '@/features/offline/useGestures';
import { writeAnswers } from '@/testing/fakeWrites';
import { letGo, takeCard } from '@/testing/pan';
import {
  actionsOf,
  chooseAction,
  chooseInMenu,
  goBack,
  inTab,
  renderApp,
  settle,
  styleOf,
  textOf,
} from '@/testing/renderApp';
import { contrast } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import {
  buttonsRow,
  buttonUnder,
  cardOf,
  frontTitle,
  hidden,
  items,
  nextTitle,
  pileTitles,
  placeShown,
  pressNext,
  queued,
  sideWord,
  touch,
  unanswered,
  wordsUnder,
} from './__fixtures__/reading';

const { light } = tokens.colors;
const today = () => inTab('today');
const block = () => today().getByTestId('today-reading', hidden);
/** The symbols drawn in it, each with its colour. */
const symbolsIn = (root: ReturnType<typeof cardOf>) =>
  root
    .queryAll((node) => /SymbolModule/.test(node.type))
    .map(({ props: { name, tintColor } }) => ({ name, tintColor }));
const isPinned = (title: string) => within(cardOf(title)).queryByLabelText('Épinglé') !== null;

/** How far from its edge a card writes what it says of its item. */
function innerMargin(title: string): unknown {
  const [text] = within(cardOf(title)).getAllByText(/example\.com/);
  for (let view = text?.parent ?? null; view !== null; view = view.parent) {
    const { padding } = styleOf(view);
    if (padding !== undefined) {
      return padding;
    }
  }
  throw new Error(`${title} has no inner margin`);
}

beforeEach(async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
  await setFontScale(1);
});

afterEach(async () => {
  jest.mocked(useColorScheme).mockReturnValue('light');
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('Two buttons under a card do what its swipes do', () => {
  test('The first button does what the swipe to the right does', async () => {
    const six = items(6);
    const app = await renderApp({ content: { items: six }, ...unanswered });
    expect(wordsUnder('Élément 1')).toEqual(['Lu', 'Épingler']);

    await touch(buttonUnder('Élément 1', 'Lu'));

    expect([frontTitle(), nextTitle()]).toEqual(['Élément 2', 'Élément 3']);
    expect(wordsUnder('Élément 2')).toEqual(['Lu', 'Épingler']);
    expect(toastText()).toBe('Lu.');
    expect(await queued(app)).toEqual([
      { itemId: six[0]!.id, kind: 'reading', body: { read_status: 'read' } },
    ]);
    expect(app.pathname()).toBe('/');
    // With its « Annuler », as after the swipe.
    await settle(400);
    expect(await pileTitles()).toEqual([2, 3, 4, 5, 6].map((n) => `Élément ${n}`));
    await pressUndo();
    await settle();
    expect(frontTitle()).toBe('Élément 1');
  });

  test('The second button does what the swipe to the left does', async () => {
    const app = await renderApp({ content: { items: items(2) }, ...unanswered });

    await touch(buttonUnder('Élément 1', 'Épingler'));
    expect(isPinned('Élément 1')).toBe(true);
    // Its own state is seen on it.
    const pinned = buttonUnder('Élément 1', 'Ne plus épingler');
    expect(symbolsIn(pinned)).toEqual([{ name: 'pin.fill', tintColor: light.accent }]);
    expect([frontTitle(), nextTitle()]).toEqual(['Élément 1', 'Élément 2']);
    expect(toastText()).toBe('Épinglé.');

    await settle(1_000);
    await touch(buttonUnder('Élément 1', 'Ne plus épingler'));
    expect(isPinned('Élément 1')).toBe(false);
    expect(toastText()).toBe('Plus épinglé.');
    expect(wordsUnder('Élément 1')).toEqual(['Lu', 'Épingler']);
    expect(app.pathname()).toBe('/');
  });

  test('A side set to none has no button', async () => {
    await renderApp({
      content: { items: items(1) },
      itemGestures: { right: 'none', left: 'pin' },
      ...unanswered,
    });
    expect(wordsUnder('Élément 1')).toEqual(['Épingler']);

    await renderApp({
      content: { items: items(1) },
      itemGestures: { right: 'none', left: 'none' },
      ...unanswered,
    });
    expect(buttonsRow('Élément 1')).toBeNull();
  });

  test('the place is there without them, on the trailing side', async () => {
    await renderApp({
      content: { items: items(2) },
      itemGestures: { right: 'none', left: 'none' },
      ...unanswered,
    });

    expect([wordsUnder('Élément 1'), placeShown()]).toEqual([[], '1 sur 2']);
    expect(styleOf(today().getByTestId('reading-next', hidden)).marginLeft).toBe('auto');
  });

  test('The buttons are there once', async () => {
    await renderApp({ content: { items: items(5) }, ...unanswered });

    expect(today().getAllByTestId('card-buttons', hidden)).toHaveLength(1);
    expect(within(block()).getAllByText('Lu', hidden)).toHaveLength(2);
    expect(wordsUnder('Élément 1')).toEqual(['Lu', 'Épingler']);
  });

  test('The buttons follow the setting chosen on the other iPhone', async () => {
    await renderApp({
      content: { items: items(2) },
      itemGestures: { right: 'pin', left: 'correct' },
      ...unanswered,
    });

    expect(wordsUnder('Élément 1')).toEqual(['Épingler', 'Corriger']);
    await pressNext();
    expect(wordsUnder('Élément 2')).toEqual(['Épingler', 'Corriger']);
  });

  test('« Annuler » brings back a card read by its button', async () => {
    const two = items(2);
    const app = await renderApp({ content: { items: two }, ...unanswered });

    await touch(buttonUnder('Élément 1', 'Lu'), 500);
    expect([frontTitle(), placeShown()]).toEqual(['Élément 2', null]);
    await pressUndo();
    await settle();

    expect([frontTitle(), nextTitle()]).toEqual(['Élément 1', 'Élément 2']);
    expect(wordsUnder('Élément 1')).toEqual(['Lu', 'Épingler']);

    await settle(1_000);
    await touch(buttonUnder('Élément 1', 'Lu'));
    expect([frontTitle(), placeShown()]).toEqual(['Élément 2', null]);
    expect((await queued(app)).at(-1)).toEqual({
      itemId: two[0]!.id,
      kind: 'reading',
      body: { read_status: 'read' },
    });
  });

  test('The buttons are whole at an accessibility size', async () => {
    await renderApp({ content: { items: items(1, { is_pinned: true }) }, ...unanswered });
    await setFontScale(3.571);

    expect(wordsUnder('Élément 1')).toEqual(['Lu', 'Ne plus épingler']);
    expect(styleOf(buttonsRow('Élément 1')!)).toMatchObject({
      flexDirection: 'row',
      flexWrap: 'wrap',
    });
    for (const word of wordsUnder('Élément 1')) {
      const button = buttonUnder('Élément 1', word);
      expect(styleOf(button).minHeight).toBeGreaterThanOrEqual(44);
      expect(styleOf(button).height).toBeUndefined();
      const { numberOfLines, maxFontSizeMultiplier } = within(button).getByText(word, hidden).props;
      expect([numberOfLines, maxFontSizeMultiplier]).toEqual([undefined, undefined]);
    }
  });

  test('The same action may be on both sides', async () => {
    const six = items(6);
    const app = await renderApp({
      content: { items: six },
      itemGestures: { right: 'read', left: 'read' },
      ...unanswered,
    });
    const setTo = async (right: ItemGestureAction, left: ItemGestureAction) => {
      app.server.itemGestures.kept = { right, left };
      await app.syncs({});
    };
    const shown = (title: string, words: string[]) => {
      expect(frontTitle()).toBe(title);
      expect(wordsUnder(title)).toEqual(words);
    };
    /** Presses a button of the first card by its side, whatever its word. */
    const pressFirst = async (side: 0 | 1) => {
      const button = within(buttonsRow(frontTitle()!)!).getAllByRole('button', hidden)[side];
      await touch(button!);
      await settle(1_000);
    };
    shown('Élément 1', ['Lu', 'Lu']);
    // The second one reads as the first does.
    await pressFirst(1);
    shown('Élément 2', ['Lu', 'Lu']);

    await setTo('pin', 'read');
    shown('Élément 2', ['Épingler', 'Lu']);
    await pressFirst(0);
    shown('Élément 2', ['Ne plus épingler', 'Lu']);
    await pressFirst(1);
    shown('Élément 3', ['Épingler', 'Lu']);

    await setTo('pin', 'pin');
    shown('Élément 3', ['Épingler', 'Épingler']);
    await setTo('pin', 'none');
    shown('Élément 3', ['Épingler']);
    await pressFirst(0);
    shown('Élément 3', ['Ne plus épingler']);

    await setTo('none', 'none');
    shown('Élément 3', []);
    expect((await queued(app)).map(({ itemId, body }) => [itemId, body])).toEqual([
      [six[0]!.id, { read_status: 'read' }],
      [six[1]!.id, { is_pinned: true }],
      [six[1]!.id, { read_status: 'read' }],
      [six[2]!.id, { is_pinned: true }],
    ]);
  });

  test.each([
    [{ right: 'read', left: 'pin' }, ['checkmark.circle', 'pin']],
    [{ right: 'annotate', left: 'correct' }, null],
  ] as const)('each shows its icon and the word of its swipe: %o', async (itemGestures, known) => {
    await renderApp({ content: { items: items(1) }, itemGestures, ...unanswered });
    const shown = wordsUnder('Élément 1').map((word) => ({
      word,
      icons: symbolsIn(buttonUnder('Élément 1', word)),
    }));

    expect(shown.map(({ word }) => word)).toEqual([
      sideWord('right')?.word,
      sideWord('left')?.word,
    ]);
    for (const { icons } of shown) {
      expect(icons).toEqual([{ name: expect.any(String), tintColor: light.textMuted }]);
    }
    if (known !== null) {
      expect(shown.map(({ icons }) => icons[0]?.name)).toEqual(known);
    }
  });

  test.each(['light', 'dark'] as const)(
    'they are the quiet foot of their card, without a frame, in the %s theme',
    async (scheme) => {
      jest.mocked(useColorScheme).mockReturnValue(scheme);
      const colours = tokens.colors[scheme];
      const [first, second] = [items(1)[0]!, items(2, { is_pinned: true })[1]!];
      await renderApp({ content: { items: [first, second] }, ...unanswered });

      // Against their card, whose text the first icon is under.
      for (const [title, icon] of [
        ['Élément 1', { name: 'pin', tintColor: colours.textMuted }],
        ['Élément 2', { name: 'pin.fill', tintColor: colours.accent }],
      ] as const) {
        if (frontTitle() !== title) {
          await pressNext();
        }
        const row = styleOf(buttonsRow(title)!);
        expect([row.marginTop, row.paddingTop, row.gap, row.rowGap]).toEqual([
          undefined,
          undefined,
          undefined,
          undefined,
        ]);
        const words = wordsUnder(title);
        expect(words.map((word) => symbolsIn(buttonUnder(title, word)))).toEqual([
          [{ name: 'checkmark.circle', tintColor: colours.textMuted }],
          [icon],
        ]);
        for (const word of words) {
          const button = () => styleOf(buttonUnder(title, word));
          for (const frame of [
            'backgroundColor',
            'borderWidth',
            'marginTop',
            'flexGrow',
          ] as const) {
            expect(button()[frame]).toBeUndefined();
          }
          expect(button()).toMatchObject({ minHeight: 44, paddingHorizontal: innerMargin(title) });
          const name = within(buttonUnder(title, word)).getByText(word, hidden);
          expect(styleOf(name)).toMatchObject({
            color: colours.text,
            fontSize: tokens.textSizes.callout,
            fontWeight: '600',
          });

          await fireEvent(buttonUnder(title, word), 'pressIn');
          expect(button()).toMatchObject({
            backgroundColor: colours.soft,
            borderRadius: tokens.radius.control,
          });
          await fireEvent(buttonUnder(title, word), 'pressOut');
          expect(button().backgroundColor).toBeUndefined();
        }
        for (const under of [colours.background, colours.soft]) {
          expect(contrast(colours.text, under)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(colours.textMuted, under)).toBeGreaterThanOrEqual(3);
          expect(contrast(icon.tintColor, under)).toBeGreaterThanOrEqual(3);
        }
      }
    },
  );

  test('they are out of what slides and of what opens the item', async () => {
    const app = await renderApp({ content: { items: items(2) }, ...unanswered });

    const around = [];
    for (let view = buttonsRow('Élément 1')!.parent; view !== null; view = view.parent) {
      around.push(view.props.testID);
    }
    expect(around).toContain('reading-part');
    expect(around).not.toContain('reading-deck');
    expect(within(cardOf('Élément 1')).queryAllByRole('button', hidden)).toEqual([]);
    await touch(buttonUnder('Élément 1', 'Épingler'));
    expect(app.pathname()).toBe('/');
  });
});

describe('A second touch on a button does nothing', () => {
  test('« Lu » touched twice reads one item', async () => {
    const three = items(3);
    const app = await renderApp({ content: { items: three }, ...unanswered });

    await touch(buttonUnder('Élément 1', 'Lu'), 200);
    expect([frontTitle(), nextTitle()]).toEqual(['Élément 2', 'Élément 3']);
    await touch(buttonUnder('Élément 2', 'Lu'), 0);
    await touch(cardOf('Élément 2'), 0);

    expect([frontTitle(), nextTitle()]).toEqual(['Élément 2', 'Élément 3']);
    expect(app.pathname()).toBe('/');
    expect(await queued(app)).toHaveLength(1);

    await settle(1_000);
    await touch(buttonUnder('Élément 2', 'Lu'));
    expect([frontTitle(), nextTitle()]).toEqual(['Élément 3', null]);
    expect((await queued(app)).map(({ itemId }) => itemId)).toEqual([three[0]!.id, three[1]!.id]);
  });

  test('« Suivante » touched twice passes two cards', async () => {
    const app = await renderApp({ content: { items: items(4) }, ...unanswered });
    const next = () => touch(today().getByTestId('reading-next', hidden));

    await next();
    await next();

    expect([frontTitle(), placeShown()]).toEqual(['Élément 3', '3 sur 4']);
    expect(await queued(app)).toEqual([]);
  });

  test('« Épingler » touched twice pins the item', async () => {
    const app = await renderApp({ content: { items: items(1) }, ...unanswered });

    await touch(buttonUnder('Élément 1', 'Épingler'), 200);
    await touch(buttonUnder('Élément 1', 'Ne plus épingler'));

    expect(isPinned('Élément 1')).toBe(true);
    expect((await queued(app)).map(({ body }) => body)).toEqual([{ is_pinned: true }]);
  });

  test('« Annoter » touched twice opens one sheet', async () => {
    const [item] = items(1);
    const app = await renderApp({
      content: { items: [item!] },
      itemGestures: { right: 'annotate', left: 'correct' },
      ...unanswered,
    });

    await touch(buttonUnder('Élément 1', 'Annoter'), 100);
    await touch(buttonUnder('Élément 1', 'Annoter'));
    expect(app.pathname()).toBe(`/annotations/${item!.id}`);

    await goBack();
    expect(app.pathname()).toBe('/');
    expect(await queued(app)).toEqual([]);
  });

  test('« Annuler » touched by the second of a double touch undoes nothing', async () => {
    const app = await renderApp({ content: { items: items(1) }, ...unanswered });

    await touch(buttonUnder('Élément 1', 'Épingler'), 200);
    expect(toastText()).toBe('Épinglé.');
    await pressUndo();
    expect(isPinned('Élément 1')).toBe(true);
    // Neither undone nor gone: it can still be undone.
    expect(toastText()).toBe('Épinglé.');
    expect(await queued(app)).toHaveLength(1);

    await settle(400);
    await pressUndo();
    await settle();
    expect(isPinned('Élément 1')).toBe(false);
    expect(toastText()).toBeNull();

    // So too for the item that « Lu » took out.
    await touch(buttonUnder('Élément 1', 'Lu'), 200);
    await pressUndo();
    expect(toastText()).toBe('Lu.');
    expect(today().queryByTestId('reading-part', hidden)).toBeNull();
  });

  test.each(['a swipe', 'the menu', 'VoiceOver'])(
    '« Annuler » of the message of %s answers at once',
    async (way) => {
      await renderApp({ content: { items: items(1) }, ...unanswered });
      if (way === 'a swipe') {
        await takeCard(-0.5);
        await letGo();
      } else if (way === 'the menu') {
        await chooseInMenu('Élément 1', 'Épingler');
      } else {
        await chooseAction(cardOf('Élément 1'), 'Épingler');
      }
      await settle(50);
      expect(toastText()).toBe('Épinglé.');

      await pressUndo();
      expect(toastText()).toBeNull();
      await settle();
      expect(isPinned('Élément 1')).toBe(false);
    },
  );

  test('the block takes no touch for 400 ms, and the screen under it still does', async () => {
    await renderApp({ content: { items: items(2) }, ...unanswered });
    const taken = () => block().props.pointerEvents ?? 'auto';
    expect(taken()).toBe('auto');
    // Always a view of its own for iOS, which would otherwise make it and take it away each time.
    expect(block().props.collapsable).toBe(false);

    await touch(buttonUnder('Élément 1', 'Épingler'), 390);
    expect(taken()).toBe('none');
    for (let view = block().parent; view !== null; view = view.parent) {
      expect(view.props.pointerEvents).not.toBe('none');
    }
    await settle(20);
    expect(taken()).toBe('auto');
  });

  test('neither a swipe, the menu nor VoiceOver stops the touches', async () => {
    await renderApp({ content: { items: items(4) }, ...unanswered });
    const taken = () => block().props.pointerEvents ?? 'auto';

    await takeCard(-0.5);
    await letGo();
    await settle(50);
    expect(isPinned('Élément 1')).toBe(true);
    expect(taken()).toBe('auto');
    await settle(1_000);
    await pressNext();
    expect(taken()).toBe('auto');
    await chooseInMenu('Élément 2', 'Épingler');
    expect(isPinned('Élément 2')).toBe(true);
    expect(taken()).toBe('auto');
    await pressNext();
    await chooseAction(cardOf('Élément 3'), 'Épingler');
    expect(taken()).toBe('auto');
    await settle();
    expect(isPinned('Élément 3')).toBe(true);
  });
});

describe('VoiceOver reads the card in front and reaches its actions', () => {
  test('The buttons under a card add nothing for VoiceOver', async () => {
    await renderApp({ content: { items: items(2) }, ...unanswered });

    const read = within(block()).getAllByRole(/^(header|button)$/);
    expect(
      read.map((one) => String(one.props.accessibilityLabel ?? textOf(one)).split(',')[0]),
    ).toEqual(['À lire', 'Tout voir (2)', 'Élément 1']);
    expect(cardOf('Élément 1').props.accessibilityValue).toEqual({ text: '1 sur 2' });
    expect(actionsOf(cardOf('Élément 1'))).toEqual([
      'Épingler',
      'Annoter',
      'Marquer comme lu',
      'Corriger…',
      'Suivante',
    ]);
    const { accessibilityElementsHidden, importantForAccessibility } =
      buttonsRow('Élément 1')!.props;
    expect([accessibilityElementsHidden, importantForAccessibility]).toEqual([
      true,
      'no-hide-descendants',
    ]);
  });
});

describe('A private item is dealt with like the others', () => {
  test('A private item marked read by its button sends only its reading write', async () => {
    const item = anItem({ title: 'Élément privé', is_private: true });
    const app = await renderApp({
      content: { items: [item] },
      writes: (writes) => {
        writes.fallback = () => writeAnswers.ok({ ...item, read_status: 'read', read_progress: 1 });
      },
    });

    await touch(buttonUnder('Élément privé', 'Lu'));
    app.engine.requestReplay();
    await settle();

    const naming = app.writes.requests.filter(
      ({ path, body }) => path.includes(item.id) || JSON.stringify(body ?? null).includes(item.id),
    );
    expect(naming.map(({ method, path, body }) => ({ method, path, body }))).toEqual([
      { method: 'PUT', path: `/api/items/${item.id}/progress`, body: { read_status: 'read' } },
    ]);
  });
});
