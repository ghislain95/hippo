import { createListOffset } from './listOffset';

describe('outside a drag', () => {
  test('the list is where its last event tells', () => {
    const list = createListOffset();
    expect(list.at()).toBeNull();

    list.told(-100, 0);
    list.told(40, 16);

    expect(list.at()).toBe(40);
  });

  test('it is still 100 ms after its last event', () => {
    const list = createListOffset();
    expect(list.isStill(0)).toBe(true);

    list.told(40, 1_000);

    expect([1_000, 1_099, 1_100].map(list.isStill)).toEqual([false, false, true]);
  });
});

describe('during a drag', () => {
  test('it is where it was last sent: the events of our own commands come late', () => {
    const list = createListOffset();
    list.told(0, 0);
    list.hold();

    list.sendTo(5);
    list.sendTo(10);
    list.told(5.2, 16);
    expect(list.at()).toBe(10);

    // Not ours: iOS moved it.
    list.told(200, 32);
    expect(list.at()).toBe(200);
  });

  test('an event of a drag does not keep the next one waiting', () => {
    const list = createListOffset();
    list.hold();
    list.sendTo(5);
    list.told(5, 1_000);
    list.letGo();

    expect(list.isStill(1_000)).toBe(true);
  });
});
