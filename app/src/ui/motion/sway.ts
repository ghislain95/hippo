/** How a body undulates (living-today design D1), from its head to its tail. */
export type Body = {
  /** Which way it goes from its head: down, or to the left. */
  axis: 'down' | 'left';
  /** The part of its length that never bends: its head. */
  still: number;
  /** How much of the whole wave it makes. */
  amplitude: number;
  /** How far a strip goes under the next one, in points: it hides the smoothing of a leaning edge. */
  under: number;
};

/** A place in a drawing, in points. */
export type Box = { left: number; top: number; width: number; height: number };

/** A strip of a body: the drawing cut at `box`, and what `leanOf` needs to move it. */
export type Strip = {
  box: Box;
  axis: Body['axis'];
  /** Its two edges, from 0 at the neck to 1 at the tail, and the points between them. */
  from: number;
  to: number;
  run: number;
  /** How long it is, with what goes under the next one. */
  size: number;
  /** How far aside the wave takes the tail, in points. */
  reach: number;
};

/** The wave: how far it goes at the tail, as a part of the length; how it grows there; its turns (rad). */
const WAVE = { reach: 0.0297, growth: 1.3, turn: 3.31 };

/** The phase of the wave where the body is the straightest: it starts, ends and rests there. */
export const AT_REST = Math.PI;

/** How far aside the body is, from 0 at the neck to 1 at the tail, as a part of its reach. */
function bendAt(along: number, phase: number): number {
  'worklet';
  return along ** WAVE.growth * Math.sin(phase - WAVE.turn * along);
}

/**
 * A drawing cut across its body in a head, which stays still, and `count` strips, in the order they are
 * drawn: each goes under the next one. They are cut at whole points.
 */
export function stripsOf(
  { axis, still, amplitude, under }: Body,
  { width, height }: { width: number; height: number },
  count: number,
): { head: Box; strips: Strip[] } {
  const length = axis === 'down' ? height : width;
  /** From the head, at a whole point from the top or from the left. */
  const whole = (at: number) =>
    axis === 'down' ? Math.round(at) : length - Math.round(length - at);
  const boxOf = (start: number, size: number): Box =>
    axis === 'down'
      ? { left: 0, top: start, width, height: size }
      : { left: length - start - size, top: 0, width: size, height };

  const neck = whole(still * length);
  const edges = Array.from({ length: count + 1 }, (_, index) =>
    index === count ? length : whole(neck + ((length - neck) * index) / count),
  );
  const along = (edge: number) => (edge - neck) / (length - neck);
  return {
    head: boxOf(0, neck + under),
    strips: edges.slice(1).map((end, index) => {
      const start = edges[index] ?? neck;
      const size = end - start + (end === length ? 0 : under);
      return {
        box: boxOf(start, size),
        axis,
        from: along(start),
        to: along(end),
        run: end - start,
        size,
        reach: amplitude * WAVE.reach * length,
      };
    }),
  };
}

/**
 * The transform of a strip at a phase of the wave: it slides and leans, so that each of its edges is
 * right on the one of the strip beside it. It may run on the UI thread.
 */
export function leanOf({ axis, from, to, run, size, reach }: Strip, phase: number) {
  'worklet';
  const start = reach * bendAt(from, phase);
  const slope = (reach * bendAt(to, phase) - start) / run;
  // It leans about its own middle, a little further than the one of its two edges.
  const aside = start + (slope * size) / 2;
  const lean = (Math.atan(slope) * 180) / Math.PI;
  // Never as « 1e-7 », which is no angle.
  return axis === 'down'
    ? [{ translateX: aside }, { skewX: `${lean.toFixed(4)}deg` }]
    : [{ translateY: aside }, { skewY: `${(-lean).toFixed(4)}deg` }];
}
