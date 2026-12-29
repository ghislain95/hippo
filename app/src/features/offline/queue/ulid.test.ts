// The capture id (design D2), on the same example as the share extension
// (targets/ShareCoreTests/UlidTests.swift).
import { newUlidBetween } from './newUlid';
import { ulid, ulidBetween } from './ulid';

const TEN_O_CLOCK = Date.parse('2026-11-13T10:00:00.000Z');

describe('ulid', () => {
  test('has the shape of the contract and starts with the instant of the capture', () => {
    const id = ulid(TEN_O_CLOCK, '0123456789ABCDEF0123');

    expect(id).toMatch(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/);
    expect(id.slice(0, 10)).toBe('01M7A5K280');
    expect(TEN_O_CLOCK).toBe(1_794_564_000_000);
  });

  test('the random part takes 80 bits, the largest values included', () => {
    expect(ulid(0, '0'.repeat(20))).toBe('0'.repeat(26));
    expect(ulid(0, 'F'.repeat(20))).toBe('0'.repeat(10) + 'Z'.repeat(16));
    expect(ulid(2 ** 48 - 1, 'f'.repeat(20))).toBe('7' + 'Z'.repeat(25));
    // One bit at each end of the random part.
    expect(ulid(0, `${'0'.repeat(19)}1`)).toBe(`${'0'.repeat(25)}1`);
    expect(ulid(0, `8${'0'.repeat(19)}`)).toBe(`${'0'.repeat(10)}G${'0'.repeat(15)}`);
  });

  test('refuses a random part of another length', () => {
    expect(() => ulid(0, '00')).toThrow('80 bits');
  });
});

describe('ulidBetween', () => {
  const SHAPE = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/;
  const LAST = `7${'Z'.repeat(25)}`;
  const [none, all] = ['0'.repeat(40), 'f'.repeat(40)];
  const id = (end: string) => end.padStart(26, '0');

  test('is after the one and before the other, from the first place to the last', () => {
    expect(ulidBetween(id('1'), id('5'), none)).toBe(id('2'));
    // 2, 3 and 4, by the rest of the draw.
    expect(ulidBetween(id('1'), id('5'), `${'0'.repeat(39)}2`)).toBe(id('4'));
    expect(ulidBetween(id('1'), id('5'), `${'0'.repeat(39)}3`)).toBe(id('2'));
    expect(ulidBetween(id('Z'), id('12'), none)).toBe(id('10'));
  });

  test('without a neighbour it goes from the first id to the last, and keeps their shape', () => {
    expect(ulidBetween(null, id('1'), all)).toBe(id('0'));
    expect(ulidBetween(null, null, none)).toBe(id('0'));
    expect(ulidBetween(`7${'Z'.repeat(24)}Y`, null, all)).toBe(LAST);
    for (const drawn of [none, all, '9'.repeat(40), '0123456789abcdef'.repeat(3).slice(0, 40)]) {
      const between = ulidBetween(ulid(TEN_O_CLOCK, '0'.repeat(20)), null, drawn)!;
      expect(between).toMatch(SHAPE);
      expect(between > ulid(TEN_O_CLOCK, '0'.repeat(20))).toBe(true);
    }
  });

  test('there is none between two neighbours, nor out of the ids', () => {
    expect(ulidBetween(id('1'), id('2'), all)).toBeNull();
    expect(ulidBetween(id('2'), id('2'), all)).toBeNull();
    expect(ulidBetween(null, id('0'), all)).toBeNull();
    expect(ulidBetween(LAST, null, all)).toBeNull();
    expect(() => ulidBetween(null, null, 'f')).toThrow('160 bits');
  });

  test('a new name is the one of now where it is in its place, else one in between', () => {
    const [past, future] = [ulid(TEN_O_CLOCK - 9e9, all.slice(20)), ulid(2 ** 47, all.slice(20))];
    jest.spyOn(Date, 'now').mockReturnValue(TEN_O_CLOCK);
    const ofNow = (name: string) => name.startsWith('01M7A5K280');
    expect(ofNow(newUlidBetween(null, null))).toBe(true);
    expect(ofNow(newUlidBetween(past, null))).toBe(true);
    const before = newUlidBetween(null, past);
    expect([ofNow(before), before < past]).toEqual([false, true]);
    // The clock of the other iPhone is ahead.
    expect(newUlidBetween(future, null) > future).toBe(true);
    // No place between them: after both, and never the name of one.
    expect(ofNow(newUlidBetween(id('1'), id('2')))).toBe(true);
    // Two iPhones that ask for the same place.
    expect(newUlidBetween(null, past)).not.toBe(newUlidBetween(null, past));
    jest.restoreAllMocks();
  });

  test('thirty in a row at the same place keep their order', () => {
    let next = ulid(TEN_O_CLOCK, all.slice(20));
    for (let count = 0; count < 30; count += 1) {
      const name = newUlidBetween(null, next);
      expect(name < next).toBe(true);
      next = name;
    }
  });
});
