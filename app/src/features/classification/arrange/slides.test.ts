// Where the rows come from once a category was let go (fluid-changes).
import { slidesAfter } from './slides';

const HEIGHTS: Record<number, number> = { 1: 50, 2: 60, 3: 50, 4: 40 };
const slides = (options: Partial<Parameters<typeof slidesAfter>[0]>) => [
  ...slidesAfter({
    before: [1, 2, 3],
    after: [1, 2, 3],
    heightOf: (id) => HEIGHTS[id]!,
    id: 3,
    heldAt: null,
    most: 800,
    ...options,
  }),
];

describe('slidesAfter', () => {
  test('the category comes from where its copy was, those it passed from where they were', () => {
    expect(slides({ after: [3, 1, 2], heldAt: 20 })).toEqual([
      [3, 20],
      [1, -50],
      [2, -50],
    ]);
  });

  test('let go where nothing changes, it alone goes back to its place', () => {
    expect(slides({ heldAt: 30 })).toEqual([[3, -80]]);
  });

  test('moved without a finger, it comes from its place of before', () => {
    expect(slides({ after: [1, 3, 2] })).toEqual([
      [3, 60],
      [2, -50],
    ]);
  });

  test('a row that was not shown is simply there', () => {
    expect(slides({ after: [1, 4, 2, 3] })).toEqual([
      [2, -40],
      [3, -40],
    ]);
  });

  test('no way is longer than the window', () => {
    expect(slides({ heldAt: 5_000 })).toEqual([[3, 800]]);
  });
});
