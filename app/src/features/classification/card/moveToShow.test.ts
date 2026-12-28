import { moveToShow } from './moveToShow';

const self = { height: 50, wasAbove: false };

test('nothing moves when the category is seen under the row touched', () => {
  expect(moveToShow({ row: { y: 600, height: 50 }, self, top: 300, bottom: 720, gap: 8 })).toBe(0);
});

test('the list goes as far as what hides the category', () => {
  expect(moveToShow({ row: { y: 660, height: 50 }, self, top: 300, bottom: 720, gap: 8 })).toBe(48);
});

test('a category that was above leaves its room to the row touched', () => {
  const row = { y: 660, height: 50 };
  expect(
    moveToShow({ row, self: { height: 50, wasAbove: true }, top: 300, bottom: 720, gap: 8 }),
  ).toBe(0);
});

test('a row touched half under the head comes back out of it', () => {
  const row = { y: 280, height: 50 };
  expect(moveToShow({ row, self, top: 300, bottom: 720, gap: 8 })).toBe(-28);
});

test('one that goes under the head, the category having left from above it, too', () => {
  const row = { y: 310, height: 50 };
  const above = { height: 50, wasAbove: true };
  expect(moveToShow({ row, self: above, top: 300, bottom: 720, gap: 8 })).toBe(-48);
});

test('with too little room for both, the row touched stays in sight', () => {
  const row = { y: 320, height: 50 };
  expect(moveToShow({ row, self, top: 300, bottom: 380, gap: 8 })).toBe(12);
});
