import { revealOffset } from './revealOffset';

// A sheet drawn from 56 to 784 under a header of 62, its content at rest under the header; the
// keyboard's top at 490 (iPhone 18 Pro, in points).
const SHEET = { scrollTop: 56, contentTop: 118, headerHeight: 62, keyboardTop: 490, gap: 8 };
const AT_REST = -62;

describe('where to scroll so that the field being typed in is above the keyboard', () => {
  test('a field above the keyboard moves nothing', () => {
    expect(revealOffset({ ...SHEET, field: { top: 300, bottom: 482 } })).toBeNull();
  });

  test('a field under the keyboard comes just above it', () => {
    expect(revealOffset({ ...SHEET, field: { top: 510, bottom: 600 } })).toBe(AT_REST + 118);
  });

  test('a sheet already scrolled goes on from where it is', () => {
    const scrolled = { ...SHEET, contentTop: 18, field: { top: 510, bottom: 600 } };
    expect(revealOffset(scrolled)).toBe(AT_REST + 100 + 118);
  });

  test('a field taller than the room left shows its top, never under the header', () => {
    expect(revealOffset({ ...SHEET, field: { top: 400, bottom: 900 } })).toBe(AT_REST + 274);
    expect(revealOffset({ ...SHEET, field: { top: 120, bottom: 900 } })).toBeNull();
  });
});
