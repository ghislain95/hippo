import { seaCoversAt } from '@/ui/art/seaWay';
import { movements } from '@/ui/motion/movements';

type Size = { width: number; height: number };

/** Once the sea covers the window, how long before it is counted on (ms): the engine starts an image late. */
const SURE = 50;

/**
 * How long the sea rises before the review opens under it (rising-sea design D3), in milliseconds: whole,
 * as a timer counts them.
 */
export const risesFor = (window: Size): number => Math.round(seaCoversAt(window)) + SURE;

/** The longest it covers the window, whatever the server, iOS or the review do (ms). */
export const COVERS_MS = 260;

/** How long it takes to go: it holds nothing any more. */
export const FALLS_MS = movements.ebb.duration;
