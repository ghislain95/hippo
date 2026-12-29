// The pages « Pas à pas » draws while its pager moves (fiche-step-by-step design D1): three at most,
// the ones on screen always among them.
import { centreOf, inkedOf, placeOf } from './drawnPages';

/** The pages drawn around the one that `centreOf` gives. */
const drawnAt = (page: number, position: number) => {
  const centre = centreOf(page, placeOf(position));
  return [centre - 1, centre, centre + 1];
};

test.each<[what: string, page: number, position: number, drawn: number[]]>([
  ['at rest', 5, 5, [4, 5, 6]],
  ['one press, before it moves', 6, 5, [5, 6, 7]],
  ['one press, on its way', 6, 5.4, [5, 6, 7]],
  ['two presses, before it moves', 7, 5, [5, 6, 7]],
  ['two presses, on their way', 7, 5.9, [5, 6, 7]],
  ['two presses, past the first page', 7, 6.1, [6, 7, 8]],
  ['three presses, before it moves', 8, 5, [5, 6, 7]],
  ['three presses, past the first page', 8, 6.1, [6, 7, 8]],
  ['three presses, past the second one', 8, 7.1, [7, 8, 9]],
  ['one press back, before it moves', 4, 5, [3, 4, 5]],
  ['one press back, on its way', 4, 4.4, [3, 4, 5]],
  ['three presses back, before it moves', 2, 5, [3, 4, 5]],
  ['three presses back, on their way', 2, 3.9, [2, 3, 4]],
  ['three presses back, past the second page', 2, 2.9, [1, 2, 3]],
  ['a finger forward, its page not known yet', 5, 5.6, [4, 5, 6]],
  ['a finger further, its page not known yet', 5, 6.3, [5, 6, 7]],
  ['a finger back, its page not known yet', 5, 4.6, [4, 5, 6]],
  ['a finger further back, its page not known yet', 5, 3.7, [3, 4, 5]],
  ['pulled before the first page', 0, -0.2, [-1, 0, 1]],
  ['pulled after the last page', 9, 9.2, [8, 9, 10]],
])('%s: page %d at %d', (_what, page, position, drawn) => {
  expect(drawnAt(page, position)).toEqual(drawn);
});

test('what is on screen is drawn, wherever the pager is and whatever page is asked', () => {
  for (let page = 0; page <= 9; page += 1) {
    for (let tenth = 0; tenth <= 90; tenth += 1) {
      const position = tenth / 10;
      expect(drawnAt(page, position)).toEqual(
        expect.arrayContaining([Math.floor(position), Math.ceil(position)]),
      );
    }
  }
});

test('a place changes only when other pages come on screen', () => {
  expect([5, 5.01, 5.5, 5.99, 6].map(placeOf)).toEqual([5, 5.5, 5.5, 5.5, 6]);
});

test.each<[what: string, before: number[], page: number, position: number, after: number[]]>([
  ['at rest', [5], 5, 5, [5]],
  ['a button pressed, the pager not gone yet', [5], 6, 5, [5]],
  ['the page asked comes into sight', [5], 6, 5.5, [5, 6]],
  ['the page left is out of sight', [5, 6], 6, 6, [6]],
  ['a finger looks at the next page', [5], 5, 5.5, [5]],
  ['a page only passed on the way', [5], 8, 6.5, []],
  ['pulled before the first page', [0], 0, -0.5, [0]],
])('the strokes drawn, %s', (_what, before, page, position, after) => {
  expect(inkedOf(before, page, position)).toEqual(after);
  expect(inkedOf(after, page, position)).toBe(after);
});
