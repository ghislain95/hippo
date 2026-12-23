// What a fiche knows of the places of its parts when it is replaced under the reader's eyes (RG-62,
// fiche-redesign design D5).
import { act, render, renderHook } from '@testing-library/react-native';
import { useLayoutEffect } from 'react';

import { Anchor, AnchorsContext, useAnchors, type Anchors } from './Anchor';

/** A template with one part, laid out as soon as it is there: before React's passive effects. */
function Template({ anchors, y }: { anchors: Anchors; y: number }) {
  useLayoutEffect(() => anchors.place('key_points', { y, height: 100 }), [anchors, y]);
  return (
    <Anchor id="key_points">
      <></>
    </Anchor>
  );
}

test('another template with the same key keeps its new place', async () => {
  const { result } = await renderHook(useAnchors);
  const anchors = result.current;
  const fiche = (template: 'note' | 'generic', y: number) => (
    <AnchorsContext.Provider value={anchors}>
      <Template key={template} anchors={anchors} y={y} />
    </AnchorsContext.Provider>
  );
  const { rerender } = await render(fiche('note', 100));
  expect(anchors.placeOf('key_points')?.y).toBe(100);

  await act(async () => rerender(fiche('generic', 700)));

  expect(anchors.placeOf('key_points')?.y).toBe(700);
});
