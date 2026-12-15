// The capture id (design D2), on the same example as the share extension
// (targets/ShareCoreTests/UlidTests.swift).
import { ulid } from './ulid';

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
