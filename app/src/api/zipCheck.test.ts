// Whether a downloaded archive is a complete zip (settings design D6, « Complete archive check »),
// on zips built byte by byte (`testing/zipBytes`).
import { anEndRecord, aTruncatedZip, aZip, endRecordAt } from '@/testing/zipBytes';

import { isCompleteZip, ZIP_TAIL_BYTES } from './zipCheck';

/** The tail `download.ts` reads: the last `ZIP_TAIL_BYTES` of the file at most. */
function check(zip: Uint8Array): boolean {
  return isCompleteZip(zip.slice(Math.max(0, zip.length - ZIP_TAIL_BYTES)), zip.length);
}

describe('An archive is shared only if it is complete', () => {
  test('a complete zip', () => {
    expect(check(aZip())).toBe(true);
  });

  test('a zip of several entries', () => {
    const entries = Array.from({ length: 30 }, (_, i) => ({ name: `À trier/${i}.md`, text: 'x' }));
    expect(check(aZip({ entries }))).toBe(true);
  });

  test('an empty zip, with only its end record', () => {
    const zip = aZip({ entries: [] });
    expect(zip.length).toBe(22);
    expect(check(zip)).toBe(true);
  });

  test('a comment after the end record', () => {
    expect(check(aZip({ comment: 'Hippo export' }))).toBe(true);
  });

  test('a comment holding the signature of an end record', () => {
    // Far enough from the end to be a candidate, its own comment length reaching nowhere.
    expect(check(aZip({ comment: `PK\u0005\u0006${'x'.repeat(40)}` }))).toBe(true);
  });

  test('a zip larger than the tail read', () => {
    const zip = aZip({ entries: [{ name: 'big.md', text: 'a'.repeat(200_000) }] });
    expect(zip.length).toBeGreaterThan(ZIP_TAIL_BYTES);
    expect(check(zip)).toBe(true);
  });

  test('cut before the end record', () => {
    expect(check(aTruncatedZip())).toBe(false);
    const zip = aZip();
    expect(check(zip.slice(0, endRecordAt(zip) + 10))).toBe(false);
  });

  test('cut inside the comment', () => {
    const zip = aZip({ comment: 'Hippo export' });
    expect(check(zip.slice(0, zip.length - 3))).toBe(false);
  });

  test('an end record whose central directory does not end at it', () => {
    const zip = aZip();
    // One byte more of the entry's data: the directory ends one byte before the record.
    const at = endRecordAt(zip);
    const shifted = new Uint8Array(zip.length + 1);
    shifted.set(zip.slice(0, at));
    shifted.set(zip.slice(at), at + 1);
    expect(check(shifted)).toBe(false);
  });

  test('a Zip64 archive, as Go writes it past 65 535 entries or 4 GiB', () => {
    expect(check(aZip({ zip64: true }))).toBe(true);
    expect(check(aZip({ zip64: true, comment: 'Hippo export' }))).toBe(true);
  });

  test('a Zip64 archive whose end record keeps the real values (an entry used Zip64)', () => {
    expect(check(aZip({ zip64: true, zip64RealValues: true }))).toBe(true);
  });

  test('a Zip64 archive cut before its central directory', () => {
    expect(check(aTruncatedZip({ zip64: true }))).toBe(false);
  });

  test('a Zip64 archive cut inside its Zip64 records', () => {
    const zip = aZip({ zip64: true });
    const end = endRecordAt(zip);
    // The end record kept, the Zip64 record before it lost: the locator points elsewhere.
    const cut = new Uint8Array([...zip.slice(0, end - 30), ...zip.slice(end)]);
    expect(check(cut)).toBe(false);
  });

  test('the Zip64 marker without its records is refused', () => {
    expect(check(aZip({ zip64Marker: true }))).toBe(false);
  });

  test('a plausible end record inside the data of a cut archive', () => {
    // A stored entry whose data ends like a zip: once the archive is cut after it, the file ends
    // with that record, which points to no central directory before it.
    const fake = anEndRecord({ entries: 0, directorySize: 0, directoryOffset: 0 });
    const zip = aTruncatedZip({ entries: [{ name: 'trap.bin', data: fake }] });
    expect(zip.slice(-22)).toEqual(fake);
    expect(check(zip)).toBe(false);
  });

  test('a comment ending with a plausible end record', () => {
    // The last candidate is inconsistent; the real record before it, whose comment holds it, is.
    const fake = anEndRecord({ entries: 1, directorySize: 10, directoryOffset: 3 });
    expect(check(aZip({ comment: fake }))).toBe(true);
  });

  test('a file size that does not match the tail', () => {
    const zip = aZip();
    expect(isCompleteZip(zip, zip.length - 1)).toBe(false);
  });

  test('a tail shorter than an end record', () => {
    expect(isCompleteZip(new Uint8Array(21), 21)).toBe(false);
    expect(isCompleteZip(new Uint8Array(0), 0)).toBe(false);
  });

  test('a file that is not a zip', () => {
    expect(check(new TextEncoder().encode('<html>Bad gateway</html>'))).toBe(false);
  });
});
