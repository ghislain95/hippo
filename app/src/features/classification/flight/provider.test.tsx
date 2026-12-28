// What a screen may ask of the header that lands (category-card design D11), without the app.
import { act, render, screen } from '@testing-library/react-native';
import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';

import { resetSettings, tellSetting } from '@/testing/settings';

import { CategoryFlightProvider } from './CategoryFlightProvider';
import { useFlight, useFlightPlace, type Flights } from './flight';

jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof import('expo-router')>('expo-router'),
  useIsFocused: jest.fn(),
}));

const FROM = { x: 0, y: 62, width: 402, height: 420 };
const TO = { x: 209, y: 300, width: 177, height: 132 };

const told: { flights: Flights; aim: Flights['aim'] }[] = [];
function Shelves() {
  const flights = useFlight();
  const aim = useFlightPlace();
  useEffect(() => {
    told.push({ flights, aim });
  });
  return null;
}
const now = () => told.at(-1)!;
const app = () => (
  <CategoryFlightProvider>
    <Shelves />
  </CategoryFlightProvider>
);
const flies = () => {
  const { style } = screen.getByTestId('flight-ground', { includeHiddenElements: true }).props;
  return (style as unknown[]).flat(9).some((each) => Object.hasOwn(Object(each), 'animationName'));
};

const onOver = jest.fn();
let left: boolean | undefined;
const leave = () =>
  act(async () => {
    left = now().flights.leave({ id: 40, colour: '#32851B', icon: 'leaf', from: FROM }, onOver);
  });

beforeEach(async () => {
  jest.useFakeTimers();
  resetSettings();
  onOver.mockClear();
  jest.mocked(useIsFocused).mockReturnValue(false);
  await render(app());
  await leave();
});

test('it goes once the card over the screen has gone, and not before', async () => {
  await act(async () => now().aim(40, TO));
  expect(flies()).toBe(false);

  jest.mocked(useIsFocused).mockReturnValue(true);
  await screen.rerender(app());
  expect(flies()).toBe(true);
});

test('the place of another category is not its own', async () => {
  jest.mocked(useIsFocused).mockReturnValue(true);
  await screen.rerender(app());

  await act(async () => now().aim(41, TO));
  expect(flies()).toBe(false);

  await act(async () => now().aim(40, TO));
  expect(flies()).toBe(true);
});

describe('the card is told whether its header has left, and when nothing is left of it', () => {
  test.each([
    ['without a place, a moment later', async () => undefined, 600],
    ['there', async () => now().aim(40, TO), 560],
    ['as its screen is left', async () => now().flights.drop(), 0],
  ])('%s', async (_, ends, ms) => {
    jest.mocked(useIsFocused).mockReturnValue(true);
    await screen.rerender(app());
    expect(left).toBe(true);
    await act(async () => ends());
    if (ms > 0) {
      await act(async () => jest.advanceTimersByTime(ms - 1));
      expect(onOver).not.toHaveBeenCalled();
      await act(async () => jest.advanceTimersByTime(1));
    }
    expect(onOver).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('flight-ground', { includeHiddenElements: true })).toBeNull();
  });

  test.each(['reduceMotionChanged', 'screenReaderChanged'] as const)(
    'nothing leaves it, nor is over: %s',
    async (setting) => {
      await act(async () => jest.advanceTimersByTime(600));
      onOver.mockClear();
      await act(async () => tellSetting(setting, true));

      await leave();

      expect(left).toBe(false);
      expect(onOver).not.toHaveBeenCalled();
      expect(screen.queryByTestId('flight-ground', { includeHiddenElements: true })).toBeNull();
    },
  );
});
