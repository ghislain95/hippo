import type { DiveStop } from './stops';

/** A line of the menu of periods: `key` is that of the stop it goes to. */
export type PeriodLine = { key: string; title: string };

/** An earlier year, and the lines of its months. */
export type YearLine = { key: string; title: string; lines: PeriodLine[] };

/**
 * The periods that have a stop, as the menu of « Plonger » names them (dive design D5): those of the
 * current year, then one line by earlier year. The current week is of the current year, even when it
 * started in the one before.
 */
export function periodLines(stops: readonly DiveStop[], now: number): (PeriodLine | YearLine)[] {
  const current = new Date(now).getFullYear();
  const lines: (PeriodLine | YearLine)[] = [];
  stops.forEach(({ key, title, period }) => {
    const line = { key, title };
    const year = period.before === null ? current : new Date(period.from).getFullYear();
    const last = lines.at(-1);
    if (year === current) {
      lines.push(line);
    } else if (last !== undefined && 'lines' in last && last.key === `${year}`) {
      last.lines.push(line);
    } else {
      lines.push({ key: `${year}`, title: `${year}`, lines: [line] });
    }
  });
  return lines;
}
