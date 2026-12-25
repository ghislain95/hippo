// What a touch leaves on Aujourd'hui and on the lists of the app: nothing (touch-and-depth design D1).
// The drop itself: `ui/motion/InkDrop.test.tsx`.
import { aroundEachTest, hidden, today } from './scene/__fixtures__/scene';
import { showWhole } from './__fixtures__/thread';

import { screen } from 'expo-router/testing-library';
import { holdPress, liftPress, wait } from '@/testing/press';
import { goBack, inTab, pressTab, settle } from '@/testing/renderApp';

type Host = ReturnType<typeof screen.getByRole>;

aroundEachTest();

/** The drops of the whole app, the screens under the one shown included. */
const drops = () => screen.queryAllByTestId('ink-drop', hidden).length;

describe('What opens something answers with a drop of ink', () => {
  test('Nothing of a drop is left at rest', async () => {
    await showWhole();
    const tapped = async (control: Host) => {
      const seen = [drops()];
      await holdPress(control);
      seen.push(drops());
      await liftPress(control);
      await wait(500);
      return [...seen, drops()];
    };

    // A card, then an event, with the scene, the thread and every block around.
    expect(drops()).toBe(0);
    for (const name of [/^Élément du 12-14, /, /^Actualité 1/]) {
      expect(await tapped(today().getByRole('button', { name }))).toEqual([0, 1, 0]);
      await goBack();
    }

    await pressTab('library');
    expect(drops()).toBe(0);
    const shelves = inTab('library');
    expect(await tapped(shelves.getByRole('button', { name: /^À lire, / }))).toEqual([0, 1, 0]);
    await settle();
    const rows = inTab('library').getAllByTestId('item-row');
    expect(rows.length).toBeGreaterThan(5);
    expect(await tapped(rows[2]!)).toEqual([0, 1, 0]);
  });
});
