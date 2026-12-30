// Where an image shown full screen stands, zoomed and moved by a finger. Pure; run on the UI thread.
import type { Frame } from './editing/place';

export type Size = { width: number; height: number };

/** Its middle from the middle of the window, in points, and how much larger it is than when it holds in it. */
export type Stand = { x: number; y: number; scale: number };

export const VIEWER = {
  /** How large a double tap makes it, and two fingers at least, at most. */
  double: 2.5,
  most: 4,
  /** How small two fingers make it before it comes back. */
  least: 0.7,
  /** How much of the finger's way it still goes past its edges, or upwards. */
  resistance: 0.35,
  /** How far down it is let go for it to close, in points, or how fast it is thrown, in points a second. */
  far: 110,
  speed: 800,
  /** The least distance of a throw, in points. */
  thrown: 24,
  /** How far below its place it comes from when the page does not say where it is, in points. */
  rise: 24,
} as const;

export const WHOLE: Stand = { x: 0, y: 0, scale: 1 };

/** The size at which an image of this ratio holds in the window, whole. */
export function heldIn(ratio: number, window: Size): Size {
  const width = Math.min(window.width, window.height * ratio);
  return { width, height: width / ratio };
}

/** What an image of this ratio takes of its place on the page, which may have another one. */
export function drawnIn(place: Frame, ratio: number): Frame {
  const { width, height } = heldIn(ratio, place);
  return {
    x: place.x + (place.width - width) / 2,
    y: place.y + (place.height - height) / 2,
    width,
    height,
  };
}

/** How it stands to be over its place on the page. */
export function standOver(frame: Frame, held: Size, window: Size): Stand {
  return {
    x: frame.x + frame.width / 2 - window.width / 2,
    y: frame.y + frame.height / 2 - window.height / 2,
    scale: frame.width / held.width,
  };
}

/** How large it may be: a long screenshot, narrow once whole, may at least be as wide as the window. */
export function mostOf(held: Size, window: Size): number {
  return Math.max(VIEWER.most, (1.5 * window.width) / held.width);
}

/** The most pixels that are asked of iOS for one image: 64 MB once decoded, more than a photo of 12 MP. */
const MOST_PIXELS = 16_000_000;

/**
 * How many times larger than whole it is laid out, then drawn smaller: iOS decodes an image for the size of
 * its view, whatever its transform, and it would be blurred once zoomed. As large as it may be made, short
 * of `MOST_PIXELS`; iOS never decodes more than the image has.
 */
export function laidOutAt(held: Size, window: Size, density: number): number {
  const pixels = held.width * held.height * density * density;
  return Math.max(1, Math.min(mostOf(held, window), Math.sqrt(MOST_PIXELS / pixels)));
}

/** How large a double tap makes it: wide enough to be read. */
export function doubleOf(held: Size, window: Size): number {
  return Math.max(VIEWER.double, window.width / held.width);
}

/** How far its middle may go on each side, for its edges not to come inside the window. */
export function reachOf(scale: number, held: Size, window: Size): { x: number; y: number } {
  'worklet';
  return {
    x: Math.max((held.width * scale - window.width) / 2, 0),
    y: Math.max((held.height * scale - window.height) / 2, 0),
  };
}

const between = (value: number, least: number, most: number) => {
  'worklet';
  return Math.min(Math.max(value, least), most);
};

/** At this size, what is under the finger (from the middle of the window) staying under it. */
export function zoomedAbout(stand: Stand, finger: { x: number; y: number }, scale: number): Stand {
  'worklet';
  const grown = scale / stand.scale;
  return {
    x: finger.x - (finger.x - stand.x) * grown,
    y: finger.y - (finger.y - stand.y) * grown,
    scale,
  };
}

/** Where it comes to rest from there: neither too small nor too large, no edge inside the window. */
export function atRest(stand: Stand, most: number, held: Size, window: Size): Stand {
  'worklet';
  const scale = between(stand.scale, 1, most);
  const reach = reachOf(scale, held, window);
  return {
    x: between(stand.x, -reach.x, reach.x),
    y: between(stand.y, -reach.y, reach.y),
    scale,
  };
}

/** One coordinate of it, that a finger moves by `change`: it resists past its `reach`. */
export function movedBy(value: number, change: number, reach: number): number {
  'worklet';
  const outwards = Math.abs(value) >= reach && value * change >= 0;
  return value + (outwards ? VIEWER.resistance * change : change);
}

/** Whether it closes, let go this far down at this speed. */
export function closesAt(down: number, speed: number): boolean {
  'worklet';
  return speed > VIEWER.speed ? down > VIEWER.thrown : down > VIEWER.far && speed > -VIEWER.speed;
}

/** How much of its ground is left as it is pulled down, and how much smaller it is. */
export function pulledTo(down: number, window: Size): { ground: number; scale: number } {
  'worklet';
  const part = between(down / (window.height / 2), 0, 1);
  return { ground: 1 - part, scale: 1 - 0.25 * part };
}

/** From a stand to another, `part` of the way done. */
export function onTheWay(from: Stand, to: Stand, part: number): Stand {
  'worklet';
  return {
    x: from.x + (to.x - from.x) * part,
    y: from.y + (to.y - from.y) * part,
    scale: from.scale + (to.scale - from.scale) * part,
  };
}
