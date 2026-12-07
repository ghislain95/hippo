// Whether a downloaded export is a complete zip (settings design D6, « Complete archive check »):
// a connection cut may reach the app as a clean end, and the server writes the central directory
// only once the archive is whole (markdown-export design D1). Pure: bytes in, an answer out.

/** The end-of-central-directory record: its signature and its size without the comment. */
const END_SIGNATURE = 0x06054b50;
const END_SIZE = 22;
/** The largest comment a zip may carry. */
const MAX_COMMENT = 0xffff;
/** Zip64 (Go's archive/zip past 65 535 entries, or a directory or offset of 4 GiB). */
const ZIP64_END_SIGNATURE = 0x06064b50;
const ZIP64_END_SIZE = 56;
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50;
const ZIP64_LOCATOR_SIZE = 20;
/** The values of the end record that say « read the Zip64 end record ». */
const MAX_16 = 0xffff;
const MAX_32 = 0xffffffff;

/** The bytes to read at the end of the file: the record and the largest comment. */
export const ZIP_TAIL_BYTES = END_SIZE + MAX_COMMENT;

/**
 * True when `tail`, the last bytes of a file of `fileSize` bytes (all of it, or `ZIP_TAIL_BYTES`
 * at least), ends with an end-of-central-directory record whose comment reaches the end of the
 * file and whose central directory ends exactly where the record starts (where the Zip64 end
 * record starts, for a Zip64 archive).
 */
export function isCompleteZip(tail: Uint8Array, fileSize: number): boolean {
  if (tail.length < END_SIZE || tail.length > fileSize) {
    return false;
  }
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  const tailStart = fileSize - tail.length;
  // Backwards, every candidate whose comment reaches the end: data or a comment may hold a
  // plausible record, which the central directory's position tells apart.
  for (let at = tail.length - END_SIZE; at >= 0; at -= 1) {
    if (
      view.getUint32(at, true) === END_SIGNATURE &&
      at + END_SIZE + view.getUint16(at + 20, true) === tail.length &&
      directoryEndsAtRecord(view, at, tailStart)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Whether the central directory the record at `at` (in the tail) points to ends right before it,
 * or right before the Zip64 end record its locator points to. Go writes the Zip64 records past
 * 65 535 entries or 4 GiB (the record then reads 0xFFFF and 0xFFFFFFFF), and also when only an
 * entry used Zip64 (the record then keeps the real values).
 */
function directoryEndsAtRecord(view: DataView, at: number, tailStart: number): boolean {
  return plainDirectoryEnds(view, at, tailStart) || zip64DirectoryEnds(view, at, tailStart);
}

function plainDirectoryEnds(view: DataView, at: number, tailStart: number): boolean {
  const entries = view.getUint16(at + 10, true);
  const size = view.getUint32(at + 12, true);
  const offset = view.getUint32(at + 16, true);
  // A Zip64 marker says the real values are elsewhere.
  return (
    entries !== MAX_16 && size !== MAX_32 && offset !== MAX_32 && offset + size === tailStart + at
  );
}

/**
 * The locator right before the record gives the Zip64 end record's position: in the tail, right
 * before the locator, and the central directory must end at it.
 */
function zip64DirectoryEnds(view: DataView, at: number, tailStart: number): boolean {
  const locatorAt = at - ZIP64_LOCATOR_SIZE;
  if (locatorAt < 0 || view.getUint32(locatorAt, true) !== ZIP64_LOCATOR_SIGNATURE) {
    return false;
  }
  const recordAt = uint64(view, locatorAt + 8) - tailStart;
  if (
    recordAt !== locatorAt - ZIP64_END_SIZE ||
    recordAt < 0 ||
    view.getUint32(recordAt, true) !== ZIP64_END_SIGNATURE
  ) {
    return false;
  }
  return uint64(view, recordAt + 48) + uint64(view, recordAt + 40) === tailStart + recordAt;
}

/** An unsigned 64-bit little-endian field, exact up to 2^53 (far beyond any archive). */
function uint64(view: DataView, at: number): number {
  return view.getUint32(at, true) + view.getUint32(at + 4, true) * 2 ** 32;
}
