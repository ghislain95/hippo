import { Dimensions, type ViewInstance } from 'react-native';

/** Where a view is in the window, in points. */
export type Frame = { x: number; y: number; width: number; height: number };

type Placed = Pick<ViewInstance, 'getBoundingClientRect' | 'parentElement'>;

/** Where a view of a screen is in the window; null for one that is not laid out. */
export function frameOnScreen(view: Placed | null): Frame | null {
  if (view === null) {
    return null;
  }
  const { x, y, width, height } = view.getBoundingClientRect();
  return width === 0 || height === 0 ? null : { x, y, width, height };
}

/**
 * The same for a view of a native sheet: there, React Native counts from the top of the sheet and not of
 * the window (seen on the simulator, category-card design D11). A sheet is at the bottom of the window, and
 * all that is around it is as high as the window: its height is that of the outermost view that is not.
 */
export function frameInSheet(view: Placed | null): Frame | null {
  const frame = frameOnScreen(view);
  if (view === null || frame === null) {
    return null;
  }
  const window = Dimensions.get('window').height;
  let sheet = window;
  for (let around = view.parentElement; around != null; around = around.parentElement) {
    const { height } = around.getBoundingClientRect();
    if (height > 0 && height < window) {
      sheet = height;
    }
  }
  return { ...frame, y: frame.y + window - sheet };
}
