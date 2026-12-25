// Where a view that is followed is in a page (living-today design D7), on the real engine of Reanimated.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, View } from 'react-native';

import { RevealColumn, RevealScope, usePlaceInPage, useReveals, type Reveals } from './Reveal';
import { useScrollPosition } from './scroll';

jest.unmock('react-native-reanimated');

let reveals: Reveals;
const places = new Map<string, ReturnType<typeof usePlaceInPage>>();

function Room({ name }: { name: string }) {
  const place = usePlaceInPage();
  return (
    <View
      testID={name}
      onLayout={(event) => {
        places.set(name, place);
        place.onLayout?.(event);
      }}
    />
  );
}

/** One room in the page, two in a column of it. */
function Page({ rooms = ['first', 'second'] }: { rooms?: string[] }) {
  const scope = useReveals(useScrollPosition());
  return (
    <RevealScope value={scope}>
      <View testID="page" onLayout={() => (reveals = scope)} />
      <RevealColumn testID="column">
        {rooms.map((name) => (
          <Room key={name} name={name} />
        ))}
      </RevealColumn>
      <Room name="last" />
    </RevealScope>
  );
}

const layOut = (testID: string, y: number) =>
  fireEvent(screen.getByTestId(testID), 'layout', {
    nativeEvent: { layout: { x: 0, y, width: 400, height: 72 } },
  });
const placeOf = (name: string) => [places.get(name)!.top.get(), places.get(name)!.rank.get()];

async function show() {
  const app = await render(<Page />);
  await layOut('page', 0);
  await act(async () => reveals.measure({ top: 0, height: 800, under: 90 }));
  await layOut('last', 1_000);
  await layOut('second', 300);
  await layOut('first', 100);
  await layOut('column', 50);
  return app;
}

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
});

test('each knows how far down the page it is, through its columns, and how many are above it', async () => {
  const { rerender } = await show();
  expect(['first', 'second', 'last'].map(placeOf)).toEqual([
    [150, 0],
    [350, 1],
    [1_000, 2],
  ]);

  await layOut('column', 80);
  expect(['first', 'second', 'last'].map(placeOf)).toEqual([
    [180, 0],
    [380, 1],
    [1_000, 2],
  ]);

  await rerender(<Page rooms={['second']} />);
  expect(['second', 'last'].map((name) => placeOf(name)[1])).toEqual([0, 1]);
});

test('one that is laid out does not ask again where the blocks are', async () => {
  await show();
  const value = () => ({ get: () => 0, set: () => undefined }) as never;
  const block = { showsAt: value(), waits: value(), entered: value() };
  const top = jest.fn(() => 50);
  await act(async () => reveals.placed(block, { y: 0, height: 72 }, { top, moved: jest.fn() }));
  top.mockClear();

  await layOut('first', 120);
  expect(placeOf('first')).toEqual([170, 0]);
  expect(top).not.toHaveBeenCalled();

  // The column that moves moves its blocks too.
  await layOut('column', 60);
  expect(top).toHaveBeenCalled();
});
