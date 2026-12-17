// A phone in UTC or in Tokyo, while jest runs in Paris time (settings design D4): a `process.env.TZ`
// set in a test never reaches the clock (jest sandboxes `process.env`). Intl's default zone and
// Date's local fields are moved, so that a date taken from the phone's own time zone fails a test
// of Paris time. Imported by tests only.

const HOUR_MS = 3_600_000;

/** Moves the phone to UTC until the returned function is called (or `jest.restoreAllMocks`). */
export const phoneInUtc = () => phoneIn('UTC', 0);

/** Moves the phone to Tokyo, nine hours ahead of UTC all year long, as `phoneInUtc`. */
export const phoneInTokyo = () => phoneIn('Asia/Tokyo', 9);

function phoneIn(timeZone: string, hoursAhead: number): () => void {
  const RealFormat = Intl.DateTimeFormat;
  const spies: jest.SpyInstance[] = [
    jest
      .spyOn(Intl, 'DateTimeFormat')
      .mockImplementation(
        (locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) =>
          new RealFormat(locales, { timeZone, ...options }),
      ),
  ];
  const utc: [keyof Date, keyof Date][] = [
    ['getFullYear', 'getUTCFullYear'],
    ['getMonth', 'getUTCMonth'],
    ['getDate', 'getUTCDate'],
    ['getHours', 'getUTCHours'],
    ['getMinutes', 'getUTCMinutes'],
    ['getDay', 'getUTCDay'],
  ];
  for (const [local, universal] of utc) {
    spies.push(
      jest.spyOn(Date.prototype, local as 'getMonth').mockImplementation(function (this: Date) {
        const there = new Date(this.getTime() + hoursAhead * HOUR_MS);
        return (there[universal as 'getUTCMonth'] as () => number).call(there);
      }),
    );
  }
  return () => {
    for (const spy of spies) {
      spy.mockRestore();
    }
  };
}
