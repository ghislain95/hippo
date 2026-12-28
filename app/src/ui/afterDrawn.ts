/**
 * Calls once what was just told to React, or to iOS, is on the screen: the next frame draws it, and the one
 * after finds it there. Returns what gives it up.
 */
export function afterDrawn(go: () => void): () => void {
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(go);
  });
  return () => cancelAnimationFrame(frame);
}
