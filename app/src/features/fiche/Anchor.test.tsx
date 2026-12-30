// What a fiche knows of the places of its parts when it is replaced under the reader's eyes (RG-62,
// fiche-redesign design D5).
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { useLayoutEffect } from 'react';

import { Anchor, AnchorsContext, useAnchors, type Anchors } from './Anchor';
import { FoldedPart } from './FoldedPart';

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

test('a part that folds is where its fold is in the page', async () => {
  const { result } = await renderHook(useAnchors);
  const anchors = result.current;
  const layoutOf = (y: number) => ({
    nativeEvent: { layout: { x: 0, y, width: 300, height: 100 } },
  });
  await render(
    <AnchorsContext.Provider value={anchors}>
      <FoldedPart open>
        <Anchor id="web">
          <></>
        </Anchor>
      </FoldedPart>
    </AnchorsContext.Provider>,
  );
  await fireEvent(screen.getByTestId('fiche-anchor-web'), 'layout', layoutOf(0));
  await fireEvent(screen.getByTestId('fold-part'), 'layout', layoutOf(900));
  expect(anchors.placeOf('web')).toEqual({ y: 900, height: 100 });

  // Pushed by what is above it: iOS tells it of the fold alone.
  await fireEvent(screen.getByTestId('fold-part'), 'layout', layoutOf(1_200));
  expect(anchors.placeOf('web')?.y).toBe(1_200);
});
