import { aCategory, anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  callOffReturn,
  endReturn,
  inTop,
  press,
  pressTab,
  renderApp,
  settle,
  startReturn,
  statusBar,
} from '@/testing/renderApp';

const NIGHT = '2026-12-16T22:30:00+01:00';
const TARTE = { items: [anItem({ title: 'Tarte tatin' })] };

afterEach(tearDown);

// iOS tells the app that a zoomed screen has gone half a second after it has: until then, the clock
// would be white on a white page, or black on the night.
describe('The clock changes with the screen that comes, not once the other has gone', () => {
  test('a dark page over a light one', async () => {
    await renderApp({ content: { categories: [aCategory(2, 'Cuisine', { color: '#8A4B2A' })] } });
    await pressTab('library');
    await press(inTop('library').getByRole('button', { name: /^Cuisine/ }));
    await settle();
    expect(statusBar()).toBe('light');

    await startReturn();
    expect(statusBar()).toBe('dark');
    await endReturn();
    expect(statusBar()).toBe('dark');
  });

  test('a light page over a dark one', async () => {
    await renderApp({ content: TARTE, now: NIGHT });
    await press(inTop('today').getByRole('button', { name: /^Tarte tatin/ }));
    await settle();
    expect(statusBar()).toBe('dark');

    await startReturn();
    expect(statusBar()).toBe('light');
    await endReturn();
    expect(statusBar()).toBe('light');
  });

  test('a finger that lets go too soon gives it back', async () => {
    await renderApp({ content: TARTE, now: NIGHT });
    await press(inTop('today').getByRole('button', { name: /^Tarte tatin/ }));
    await settle();

    await startReturn();
    await callOffReturn();
    expect(statusBar()).toBe('dark');

    // It still closes afterwards.
    await startReturn();
    await endReturn();
    expect(statusBar()).toBe('light');
  });
});
