// Zip archives built byte by byte (settings design D6, « Complete archive check »): stored entries,
// their central directory and its end record, as Go's archive/zip writes them, Zip64 records
// included. No binary file in the repository. Imported by tests only.

/** A stored entry: its text, or raw bytes. */
export type ZipEntry = { name: string; text?: string; data?: Uint8Array };

export type ZipOptions = {
  entries?: ZipEntry[];
  /** The archive's comment, after the end record: text, or raw bytes. */
  comment?: string | Uint8Array;
  /**
   * Writes the Zip64 end record and its locator before the end record, whose count, size and
   * offset then read 0xFFFF and 0xFFFFFFFF, as Go does past 65 535 entries or 4 GiB.
   */
  zip64?: boolean;
  /**
   * With `zip64`, the end record keeps the real count, size and offset: what Go writes when only an
   * entry used Zip64 (an image of 4 GiB), the archive itself being small.
   */
  zip64RealValues?: boolean;
  /** Writes the Zip64 marker 0xFFFFFFFF in the end record without any Zip64 record. */
  zip64Marker?: boolean;
};

const encoder = new TextEncoder();

const bytesOf = (value: string | Uint8Array): Uint8Array =>
  typeof value === 'string' ? encoder.encode(value) : value;

/** CRC-32 (IEEE), as a zip entry carries it. */
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Little-endian writer of 16-, 32- and 64-bit fields. */
class Writer {
  private readonly parts: number[] = [];

  get length(): number {
    return this.parts.length;
  }

  u16(value: number): this {
    this.parts.push(value & 0xff, (value >>> 8) & 0xff);
    return this;
  }

  u32(value: number): this {
    return this.u16(value & 0xffff).u16(value >>> 16);
  }

  u64(value: number): this {
    return this.u32(value % 2 ** 32).u32(Math.floor(value / 2 ** 32));
  }

  bytes(bytes: Uint8Array): this {
    // One by one: a spread of a large entry would overflow the call stack.
    for (const byte of bytes) {
      this.parts.push(byte);
    }
    return this;
  }

  done(): Uint8Array {
    return Uint8Array.from(this.parts);
  }
}

export type EndRecord = {
  entries: number;
  directorySize: number;
  directoryOffset: number;
  comment?: string | Uint8Array;
};

/** An end-of-central-directory record alone (22 bytes and its comment). */
export function anEndRecord({
  entries,
  directorySize,
  directoryOffset,
  comment = '',
}: EndRecord): Uint8Array {
  const note = bytesOf(comment);
  return new Writer()
    .u32(0x06054b50)
    .u16(0)
    .u16(0)
    .u16(entries)
    .u16(entries)
    .u32(directorySize)
    .u32(directoryOffset)
    .u16(note.length)
    .bytes(note)
    .done();
}

/** The byte where the end-of-central-directory record starts, for a zip built by `aZip`. */
export function endRecordAt(zip: Uint8Array, comment: string | Uint8Array = ''): number {
  return zip.length - 22 - bytesOf(comment).length;
}

/** A complete zip: one local header and data per entry, the central directory, its end record. */
export function aZip({
  entries = [{ name: 'Dev/generics.md', text: '# Generics\n' }],
  comment = '',
  zip64 = false,
  zip64RealValues = false,
  zip64Marker = false,
}: ZipOptions = {}): Uint8Array {
  const out = new Writer();
  const central = new Writer();
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const data = entry.data ?? encoder.encode(entry.text ?? '');
    const crc = crc32(data);
    const offset = out.length;
    // Local file header: stored, no extra field.
    out.u32(0x04034b50).u16(20).u16(0).u16(0).u16(0).u16(0).u32(crc);
    out.u32(data.length).u32(data.length).u16(name.length).u16(0).bytes(name).bytes(data);
    // Its central directory header.
    central.u32(0x02014b50).u16(20).u16(20).u16(0).u16(0).u16(0).u16(0).u32(crc);
    central.u32(data.length).u32(data.length).u16(name.length).u16(0).u16(0);
    central.u16(0).u16(0).u32(0).u32(offset).bytes(name);
  }
  const directoryAt = out.length;
  const directory = central.done();
  out.bytes(directory);
  if (zip64) {
    const recordAt = out.length;
    // Zip64 end record (56 bytes), then its locator (20 bytes), as Go's writer.
    out.u32(0x06064b50).u64(44).u16(45).u16(45).u32(0).u32(0);
    out.u64(entries.length).u64(entries.length).u64(directory.length).u64(directoryAt);
    out.u32(0x07064b50).u32(0).u64(recordAt).u32(1);
  }
  const max = zip64 && !zip64RealValues;
  out.bytes(
    anEndRecord({
      entries: max ? 0xffff : entries.length,
      directorySize: max ? 0xffffffff : directory.length,
      directoryOffset: max || zip64Marker ? 0xffffffff : directoryAt,
      comment,
    }),
  );
  return out.done();
}

/** A zip cut before its central directory: what a connection lost mid-archive leaves. */
export function aTruncatedZip(options: ZipOptions = {}): Uint8Array {
  const zip = aZip(options);
  const view = new DataView(zip.buffer, zip.byteOffset);
  // The central directory's offset: from the Zip64 record when there is one.
  const end = endRecordAt(zip, options.comment);
  const directoryAt = options.zip64
    ? view.getUint32(end - 20 - 56 + 48, true)
    : view.getUint32(end + 16, true);
  return zip.slice(0, directoryAt);
}
