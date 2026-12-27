/** How many lines words of these widths make in a row this wide. */
function linesIn(widths: readonly number[], room: number): number {
  let lines = 1;
  let taken = 0;
  for (const width of widths) {
    if (taken > 0 && taken + width > room) {
      lines += 1;
      taken = 0;
    }
    taken += width;
  }
  return lines;
}

/**
 * The least width, to the point, in which these words make no more lines than in this room: they are then
 * about as long, and a word that was alone on the last of two gets company, unless it is longer, with the
 * one before it, than the line above was (hundredth-item design D9). Null when there is nothing to balance: one line, or a word
 * as wide as the room.
 */
export function balancedWidth(widths: readonly number[], room: number): number | null {
  const lines = linesIn(widths, room);
  const widest = Math.max(...widths);
  if (lines === 1 || widest >= room) {
    return null;
  }
  let [least, enough] = [Math.ceil(widest), Math.ceil(room)];
  while (least < enough) {
    const width = Math.floor((least + enough) / 2);
    if (linesIn(widths, width) > lines) {
      least = width + 1;
    } else {
      enough = width;
    }
  }
  // One point more: iOS adds up its own widths, which are not whole.
  return Math.min(enough + 1, room);
}
