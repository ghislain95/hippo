/** The size of a drawing of curves, in points at its largest: the one `app/art/patterns.mjs` draws. */
export const PATTERN = { width: 640, height: 480 };

/**
 * The largest frame a drawing is made for: a cover at the top of a fiche, on the widest iPhone that
 * does not fold. On a wider window, `InkPattern` makes the drawing larger.
 */
export const LARGEST = { width: 440, height: 248 };

const DRAWINGS = 4;
/** As it is, turned left to right, upside down, or both. */
const TURNS = 4;

export type Pattern = {
  /** Which drawing, from 0. */
  drawing: number;
  /** How it is turned, from 0. */
  turn: number;
  /**
   * The point of the drawing, once turned, at the middle of every frame of the item, small or large:
   * far enough from its edges for the largest one.
   */
  centre: { x: number; y: number };
};

/** 32 bits that change whole with any letter: FNV-1a, then the last mix of MurmurHash3. */
function hashOf(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/**
 * The pattern of an item, from its identifier alone (art-direction design D6): the same everywhere, at
 * every start and offline.
 */
export function patternOf(id: string): Pattern {
  let left = hashOf(id);
  /** A whole number from 0 to `count` excluded, out of what is left of the hash. */
  const pick = (count: number) => {
    const picked = left % count;
    left = Math.floor(left / count);
    return picked;
  };
  const between = (whole: number, frame: number) => frame / 2 + pick(whole - frame + 1);
  return {
    drawing: pick(DRAWINGS),
    turn: pick(TURNS),
    centre: {
      x: between(PATTERN.width, LARGEST.width),
      y: between(PATTERN.height, LARGEST.height),
    },
  };
}
