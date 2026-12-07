// A phone in UTC, while jest runs in Paris time (settings design D4): a `process.env.TZ` set in a
// test never reaches the clock (jest sandboxes `process.env`). Intl's default zone and Date's
// local fields are moved to UTC, so that a month taken from the phone's own time zone fails a
// test of Paris time. Imported by tests only.

/** Moves the phone to UTC until the returned function is called (or `jest.restoreAllMocks`). */
export function phoneInUtc(): () => void {
  const RealFormat = Intl.DateTimeFormat;
  const spies: jest.SpyInstance[] = [
    jest
      .spyOn(Intl, 'DateTimeFormat')
      .mockImplementation(
        (locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) =>
          new RealFormat(locales, { timeZone: 'UTC', ...options }),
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
        return (this[universal as 'getUTCMonth'] as () => number).call(this);
      }),
    );
  }
  return () => {
    for (const spy of spies) {
      spy.mockRestore();
    }
  };
}
