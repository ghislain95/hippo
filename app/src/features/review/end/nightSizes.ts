import { mascotPoses } from '@/ui/art/mascotPoses';
import tokens from '@/ui/theme/tokens.json';

/** The mascot on the night, its tail included, in points, and how much of it is under the front wave. */
const MASCOT = { ofWindow: 0.27, least: 170, most: 236, under: 0.2 };

/** Curled up, it is drawn smaller: at the same height it would be half as wide again. */
const ASLEEP = 0.88;

/**
 * Where the stars are, in parts of the sky from its left and its top: spread by the golden section. None
 * where the name of the moon is written.
 */
export const STARS = Array.from(
  { length: 16 },
  (_, star) => [(star * 0.618) % 1, (star * 0.271) % 1] as const,
).filter(([across, down]) => across < 0.72 || down < 0.5);

/** The moon, in points: its size by the window, and the one it keeps when its name needs the room. */
const MOON = { ofWindow: 0.1, most: 96, least: 40 };
/** Over the moon at least, then between it and its name. */
const [AIR, GAP] = [4, 6];

/** On the grid of the screen, its half too. */
const even = (points: number) => 2 * Math.floor(points / 2);

/**
 * How high the mascot is on the night, awake then asleep, and how deep in the water: it leaves its room
 * to the texts on a low window (living-review design D7).
 */
export function nightSizes(window: { height: number }): {
  awake: number;
  asleep: number;
  under: number;
} {
  const awake = Math.round(
    Math.min(Math.max(MASCOT.ofWindow * window.height, MASCOT.least), MASCOT.most),
  );
  return {
    awake,
    asleep: Math.round(ASLEEP * awake),
    under: Math.round(MASCOT.under * awake),
  };
}

/**
 * The place of the moon in the sky (sea-fantasies design D5), from the left of the window: what the mascot
 * leaves on its right, its name in the same width. `most` is how wide the moon is with all its room.
 */
export function moonSizes(window: { width: number; height: number }): {
  left: number;
  width: number;
  most: number;
} {
  const { box } = mascotPoses.asleep;
  const mascot = (box.width / box.height) * nightSizes(window).asleep;
  const left = Math.ceil((window.width + mascot) / 2);
  const width = window.width - left - tokens.spacing.sm;
  const most = even(Math.min(MOON.ofWindow * window.height, MOON.most, width - tokens.spacing.sm));
  return { left, width, most };
}

/**
 * The moon and its name in the `room` between the lines of the top and the far sea, in points from its top:
 * together in its middle. The moon gives its room to its name down to its least size; past that, the name
 * goes on over the far seas, where it is read as well, and the moon stays in the sky.
 */
export function moonIn({ most, room, name }: { most: number; room: number; name: number }): {
  size: number;
  top: number;
  nameTop: number;
} {
  const beside = room - AIR - GAP - name;
  const size = even(Math.min(most, Math.max(beside, Math.min(MOON.least, room - AIR))));
  const top = Math.max(AIR, Math.round((room - size - GAP - name) / 2));
  return { size, top, nameTop: top + size + GAP };
}
