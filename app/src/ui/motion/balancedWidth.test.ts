// The width that makes the lines of a text about as long (hundredth-item design D9).
import { balancedWidth } from './balancedWidth';

/** The words of each line, as iOS lays them in a row this wide. */
function linesOf(widths: number[], room: number): number[][] {
  const lines: number[][] = [];
  for (const width of widths) {
    const line = lines.at(-1);
    if (line !== undefined && line.reduce((sum, one) => sum + one, width) <= room) {
      line.push(width);
    } else {
      lines.push([width]);
    }
  }
  return lines;
}

test('the lines are as many as before, and about as long', () => {
  const words = [40, 56, 32, 24, 40, 40, 56, 24, 64];
  expect(linesOf(words, 320).at(-1)).toEqual([64]);

  const width = balancedWidth(words, 320)!;
  expect(linesOf(words, width)).toEqual([
    [40, 56, 32, 24, 40],
    [40, 56, 24, 64],
  ]);
});

test('never more lines than in the whole room, whatever the words', () => {
  // Made-up widths, to the third of a point, as iOS measures them.
  for (let seed = 1; seed < 400; seed += 1) {
    const words = Array.from({ length: 1 + (seed % 12) }, (_, order) => {
      const drawn = Math.abs(Math.sin(seed * 12.9898 + order * 78.233)) * 90;
      return Math.round((8 + drawn) * 3) / 3;
    });
    const room = 100 + (seed % 7) * 41;
    const width = balancedWidth(words, room) ?? room;
    expect(width).toBeLessThanOrEqual(room);
    expect(linesOf(words, width)).toHaveLength(linesOf(words, room).length);
  }
});

test('nothing to balance: one line, no word, or one as wide as its row', () => {
  expect(balancedWidth([40, 56], 320)).toBeNull();
  expect(balancedWidth([], 320)).toBeNull();
  // At the largest text sizes, a word that iOS broke in its own frame.
  expect(balancedWidth([60, 320, 80], 320)).toBeNull();
});
