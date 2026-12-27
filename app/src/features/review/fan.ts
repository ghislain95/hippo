// Where the covers of a proposal are in their fan (news-screens design D5). Pure.

/** A cover and the room of the widest fan, in points. */
export const COVER = { width: 120, height: 84 };
export const FAN_HEIGHT = 128;

/** From one cover to the next: aside, turned, and lower as it goes from the middle. */
const STEP = { x: 40, turn: 7, y: 3.5 };

export type FanPlace = { x: number; y: number; turn: number };

/** The place of a cover among `count`, from the middle of the fan: the first is on the right, over the others. */
export function fanPlace(index: number, count: number): FanPlace {
  const from = (count - 1) / 2 - index;
  return { x: from * STEP.x, y: from ** 2 * STEP.y, turn: from * STEP.turn };
}
