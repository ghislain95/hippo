// What is done to the cards of a review, one thing after the other (review-later design D1, D2).
import type { DeckCard } from './deck';
import { leave, pass, putOff, startPile, undo, type Pile } from './cardSteps';

const item = (id: string): DeckCard => ({ kind: 'item', key: `item:${id}`, id });
const kept = (id: string) => ({ key: `item:${id}`, analyzedMs: 1000 });
const keyOf = (id: string) => `item:${id}`;

/** A review of these items, the first `passed` of them passed before it was opened. */
const start = (ids: string, passed = 0): Pile =>
  startPile({
    cards: [...ids].map(item),
    passed: [...ids].slice(0, passed).map(kept),
  });

/** The steps written short: `p` passes the card in front, `l` puts it off, `u` undoes, `-A` leaves. */
function after(pile: Pile, ...steps: string[]): Pile {
  return steps.reduce((now, step) => {
    const front = now.cards[now.passed.length];
    if (step === 'p') {
      return front === undefined ? now : pass(now, kept(front.key.slice(-1)));
    }
    return step === 'l'
      ? putOff(now)
      : step === 'u'
        ? undo(now)
        : leave(now, keyOf(step[1]!), 'deleted');
  }, pile);
}

const ids = (cards: readonly { key: string }[]) => cards.map(({ key }) => key.slice(-1)).join('');
/** The cards passed, those to see, those laid aside, then the marks. */
const look = ({ cards, passed, aside, marked }: Pile) => [
  ids(cards.slice(0, passed.length)),
  ids(cards.slice(passed.length)),
  ids(aside),
  ids([...marked].map((key) => ({ key }))),
];

describe('what is done to the card in front', () => {
  test('passed, it stays before the others', () => {
    expect(look(after(start('ABC'), 'p'))).toEqual(['A', 'BC', '', '']);
  });

  test('put off, it goes last, marked', () => {
    expect(look(after(start('ABC'), 'l'))).toEqual(['', 'BCA', '', 'A']);
    expect(look(after(start('ABC'), 'p', 'l'))).toEqual(['A', 'CB', '', 'B']);
  });

  test('put off a second time, it is laid aside', () => {
    expect(look(after(start('AB'), 'l', 'l', 'l'))).toEqual(['', 'B', 'A', 'AB']);
  });

  test('put off when no other is left, it is laid aside at once, without a mark', () => {
    expect(look(after(start('A'), 'l'))).toEqual(['', '', 'A', '']);
    expect(look(after(start('AB'), 'p', 'l'))).toEqual(['A', '', 'B', '']);
  });

  test('after the last card, nothing is passed nor put off', () => {
    const ended = after(start('A'), 'p');
    expect(pass(ended, null)).toBe(ended);
    expect(putOff(ended)).toBe(ended);
  });
});

describe('« Précédente » undoes the last thing done', () => {
  test.each<[string, string, string[]]>([
    ['a card passed', 'ABC', ['p']],
    ['a card put off', 'ABC', ['l']],
    ['a card put off among two', 'AB', ['l']],
    ['a card laid aside', 'AB', ['l', 'p', 'l']],
    ['the only card, laid aside', 'A', ['l']],
    ['all of it', 'ABCD', ['p', 'l', 'l', 'p', 'l', 'l']],
  ])('%s', (_name, cards, steps) => {
    const all = steps.reduce<Pile[]>(
      (piles, step) => [...piles, after(piles.at(-1)!, step)],
      [start(cards)],
    );
    // Each one is found again as it was, in the other order.
    let now = all.at(-1)!;
    for (const before of all.toReversed().slice(1)) {
      now = undo(now);
      expect(look(now)).toEqual(look(before));
    }
    expect(now.steps).toEqual([]);
    expect(undo(now)).toBe(now);
  });

  test('the cards kept as passed come back too', () => {
    const pile = start('ABC', 2);
    expect(look(pile)).toEqual(['AB', 'C', '', '']);
    expect(look(after(pile, 'u'))).toEqual(['A', 'BC', '', '']);
    expect(look(after(pile, 'u', 'u', 'u'))).toEqual(['', 'ABC', '', '']);
  });
});

describe('a card that leaves the review is nowhere', () => {
  test.each<[string, string[], ReturnType<typeof look>]>([
    ['in front', [], ['', 'BC', '', '']],
    ['passed', ['p'], ['', 'BC', '', '']],
    ['put off', ['l'], ['', 'BC', '', '']],
    ['laid aside', ['l', 'p', 'p', 'l'], ['BC', '', '', '']],
  ])('%s', (_name, steps, expected) => {
    const pile = after(start('ABC'), ...steps, '-A');

    expect(look(pile)).toEqual(expected);
    // What was done of it cannot be undone; the rest can.
    expect(pile.steps.map(({ key }) => key)).not.toContain(keyOf('A'));
    expect(look(after(pile, 'u', 'u', 'u', 'u'))).toEqual(['', 'BC', '', '']);
    expect([...pile.left]).toEqual([keyOf('A')]);
  });

  test('the only one leaves nothing', () => {
    expect(look(after(start('A'), '-A'))).toEqual(['', '', '', '']);
  });

  test('one that the review does not hold, or that left already, changes nothing', () => {
    const pile = start('AB');
    expect(leave(pile, keyOf('Z'), 'deleted')).toBe(pile);
    const left = after(pile, '-A');
    expect(leave(left, keyOf('A'), 'deleted')).toBe(left);
  });

  test('to be analysed again, it is kept as passed; deleted, it is not', () => {
    const asked = leave(start('AB'), keyOf('A'), 'asked', kept('A'));
    expect(asked.asked).toEqual([kept('A')]);
    expect(asked.last).toEqual({ kind: 'asked', key: keyOf('A'), seen: true });

    const deleted = leave(asked, keyOf('B'), 'deleted');
    expect(deleted.asked).toEqual([kept('A')]);
    expect(deleted.last).toEqual({ kind: 'deleted', key: keyOf('B'), seen: true });
  });
});

test('the last thing done is told, for the pile to move', () => {
  const told = (pile: Pile) => [pile.last?.kind, pile.last?.key.slice(-1)];

  expect(start('AB').last).toBeNull();
  expect(told(after(start('AB'), 'p'))).toEqual(['passed', 'A']);
  expect(told(after(start('AB'), 'l'))).toEqual(['later', 'A']);
  expect(told(after(start('AB'), 'l', 'u'))).toEqual(['laterUndone', 'A']);
  expect(told(after(start('A'), 'l'))).toEqual(['aside', 'A']);
  expect(told(after(start('A'), 'l', 'u'))).toEqual(['asideUndone', 'A']);
  expect(told(after(start('A'), 'p', 'u'))).toEqual(['passedUndone', 'A']);
  // Behind the one in front, or passed, it is not seen to go.
  expect(after(start('AB'), '-B').last).toMatchObject({ seen: false });
  expect(after(start('AB'), 'p', '-A').last).toMatchObject({ seen: false });
});
