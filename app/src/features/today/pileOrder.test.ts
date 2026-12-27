// The order of the pile of « À lire », and what changes it (today-pile design D2). On the screen:
// `pile.test.tsx`.
import {
  bringBack,
  cardsOf,
  followCopy,
  passCard,
  placeOf,
  startPile,
  type Pile,
} from './pileOrder';

type Entry = { summary: { id: string } };
/** « abc »: three items, the newest first. */
const copy = (ids: string): Entry[] => [...ids].map((id) => ({ summary: { id } }));
const start = (ids: string) => startPile(copy(ids));
/** The items from the one in front on. */
const order = (pile: Pile<Entry>) =>
  cardsOf(pile)
    .slice(pile.passed.length)
    .map(({ entry }) => entry.summary.id)
    .join('');
const frontKey = (pile: Pile<Entry>) => cardsOf(pile)[pile.passed.length]?.key;
const next = (pile: Pile<Entry>) => passCard(pile, pile.front!, 'left', false);
const read = (pile: Pile<Entry>) => passCard(pile, pile.front!, 'right', true);

describe('The cards go round', () => {
  test('a card passed goes behind the last, under another key', () => {
    const pile = next(start('abc'));

    expect(order(pile)).toBe('bca');
    expect(cardsOf(pile).map(({ key }) => key)).toEqual(['a:0', 'b:0', 'c:0', 'a:1']);
    expect(order(next(next(pile)))).toBe('abc');
    expect(cardsOf(next(next(pile))).at(3)?.key).toBe('a:1');
  });

  test('the place is the one in the copy, not in the circle', () => {
    let pile = start('abc');
    const places = [placeOf(pile)];
    for (let turn = 0; turn < 3; turn += 1) {
      pile = next(pile);
      places.push(placeOf(pile));
    }
    expect(places.map((one) => `${one?.place}/${one?.count}`)).toEqual([
      '1/3',
      '2/3',
      '3/3',
      '1/3',
    ]);
  });

  test('one item alone has no place, and stays', () => {
    const pile = start('a');

    expect(placeOf(pile)).toBeNull();
    expect(next(pile)).toBe(pile);
  });

  test('a card that is not in front any more passes nothing', () => {
    const pile = next(start('abc'));

    expect(passCard(pile, 'a', 'right', true)).toBe(pile);
  });
});

describe('An action takes a card out', () => {
  test('the next one is in front before the copy says so, and after', () => {
    const pile = read(start('abcde'));
    expect(order(pile)).toBe('bcde');

    const told = followCopy(pile, copy('bcdef'));
    expect(order(told)).toBe('bcdef');
    expect(told.taken).toEqual([]);
    expect(frontKey(told)).toBe(frontKey(pile));
  });

  test('the number changes with the copy only', () => {
    const pile = read(start('abcde'));

    expect(placeOf(pile)).toEqual({ place: 1, count: 5 });
    expect(placeOf(followCopy(pile, copy('bcdef')))).toEqual({ place: 1, count: 5 });
    expect(placeOf(followCopy(pile, copy('bcde')))).toEqual({ place: 1, count: 4 });
  });

  test('after the last one comes the first', () => {
    expect(order(read(next(start('ab'))))).toBe('a');
  });

  test('the only one leaves nothing', () => {
    const pile = read(start('a'));

    expect(pile.front).toBeNull();
    expect(cardsOf(pile)).toHaveLength(1);
  });

  test('it comes back in front by its side, under the key it had', () => {
    const gone = followCopy(read(start('abc')), copy('bc'));
    const waiting = bringBack(gone, 'a');
    expect(order(waiting)).toBe('bc');

    const back = followCopy(waiting, copy('abc'));
    expect(order(back)).toBe('abc');
    expect(cardsOf(back)[0]).toMatchObject({ key: 'a:0', way: 'right' });
    expect(back.passed).toEqual([]);
  });

  test('it comes back at once while the copy still holds it, then through a copy that lost it', () => {
    const back = bringBack(read(start('abc')), 'a');
    expect(order(back)).toBe('abc');

    // The read of the action, then the one of « Annuler ».
    const lost = followCopy(back, copy('bc'));
    expect(order(lost)).toBe('bc');
    expect(order(followCopy(lost, copy('abc')))).toBe('abc');
  });

  test('one that is not the last to have left comes back in front too', () => {
    const pile = next(followCopy(read(next(start('abcd'))), copy('acd')));
    expect(order(pile)).toBe('dac');

    const back = followCopy(bringBack(pile, 'b'), copy('abcd'));
    expect(order(back)).toBe('bcda');
    expect(back.passed).toHaveLength(3);
    expect(frontKey(back)).toBe('b:1');
  });

  test('once another card is passed, it is not waited for any more', () => {
    const pile = next(bringBack(followCopy(read(next(start('abc'))), copy('ac')), 'b'));

    expect(order(followCopy(pile, copy('abc')))).toBe('abc');
  });
});

describe('The copy changes', () => {
  test('the card in front stays while another leaves', () => {
    const pile = next(start('abc'));

    const told = followCopy(pile, copy('bc'));
    expect(order(told)).toBe('bc');
    expect(frontKey(told)).toBe(frontKey(pile));
    expect(placeOf(told)).toEqual({ place: 1, count: 2 });
  });

  test('a newer item comes in front, an older one behind', () => {
    const pile = next(start('abc'));

    expect(order(followCopy(pile, copy('zabc')))).toBe('zabc');
    expect(order(followCopy(pile, copy('abcy')))).toBe('bcya');
  });

  test('a newer item waits for its turn while a finger is on the card in front', () => {
    const pile = followCopy(next(start('abc')), copy('nabc'), true);

    expect(order(pile)).toBe('bcna');
    // It has been seen to come: lifted, the finger does not bring it in front.
    expect(order(followCopy(pile, copy('nabc')))).toBe('bcna');
  });

  test('nor does one that comes back by « Annuler », which does once the finger is off', () => {
    const gone = followCopy(read(start('abc')), copy('bc'));

    const held = followCopy(bringBack(gone, 'a'), copy('abc'), true);
    expect(order(held)).toBe('bca');

    expect(order(followCopy(held, copy('abc')))).toBe('abc');
  });

  test('the one that followed takes the place of a card in front that is gone', () => {
    const pile = next(start('abcd'));

    expect(order(followCopy(pile, copy('acd')))).toBe('cda');
    // It is gone too.
    expect(order(followCopy(pile, copy('ad')))).toBe('da');
    expect(followCopy(pile, []).front).toBeNull();
  });
});

describe('VoiceOver goes to the card the user brought in front', () => {
  test('passed, taken out or back, never for what the copy changed', () => {
    const passed = next(start('abc'));
    expect(passed.focus).toBe('b:0');
    expect(read(passed).focus).toBe('c:0');
    expect(bringBack(read(passed), 'b').focus).toBe('b:0');

    expect(followCopy(passed, copy('zabc')).focus).toBeNull();
    expect(followCopy(passed, copy('ac')).focus).toBeNull();
    expect(followCopy(passed, copy('bc')).focus).toBe('b:0');
    expect(start('abc').focus).toBeNull();
  });
});
