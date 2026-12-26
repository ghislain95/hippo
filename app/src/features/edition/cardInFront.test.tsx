// What the list of an edition knows of its cards, open over it (news-cards design D10): who writes it, what
// one reads of it, and what is drawn again for it.
import { act, render, screen } from '@testing-library/react-native';
import { Profiler } from 'react';
import { Text } from 'react-native';

import {
  cardsAt,
  cardsHeld,
  cardsLeft,
  editionFinished,
  lineGrew,
  lineTouched,
  listDrawn,
  listIsBack,
  useOpenCards,
} from './cardInFront';

const MADE_AT = '2026-12-16T04:10:00Z';
const OTHER = '2026-12-15T04:10:00Z';

function Aims({ of }: { of: string }) {
  const elsewhere = useOpenCards(
    MADE_AT,
    (cards) => cards?.touched?.key === of && cards.front !== of,
  );
  return <Text>{elsewhere ? 'elsewhere' : 'in front'}</Text>;
}
function All({ of }: { of: string }) {
  return <Text testID={of}>{JSON.stringify(useOpenCards(of, (cards) => cards))}</Text>;
}
const all = (of = MADE_AT) => JSON.parse(screen.getByTestId(of).children.join('')) as unknown;
const show = () =>
  render(
    <>
      <All of={MADE_AT} />
      <All of={OTHER} />
    </>,
  );

const touched = { key: '2', top: 310 };
const OPENED = {
  touched,
  grew: expect.any(Number) as number,
  front: '2',
  stopped: '2',
  finished: false,
  left: false,
};
const touch = () =>
  act(async () => {
    lineTouched(MADE_AT, touched);
    lineGrew(MADE_AT);
  });

/** Takes each of the lists drawn away. */
let lists: (() => void)[] = [];
beforeEach(() => {
  lists = [MADE_AT, OTHER].map(listDrawn);
});
afterEach(async () => {
  await act(async () => lists.forEach((takeAway) => takeAway()));
});

test('the cards say where they are, until the list is back', async () => {
  await show();
  expect(all()).toBeNull();

  await touch();
  expect(all()).toEqual(OPENED);
  await act(async () => cardsAt(MADE_AT, { front: '3', stopped: '2' }));
  expect(all()).toEqual({ ...OPENED, front: '3' });
  await act(async () => cardsAt(MADE_AT, { front: null, stopped: null }));
  await act(async () => editionFinished(MADE_AT));
  const last = { ...OPENED, front: null, stopped: null, finished: true };
  expect(all()).toEqual(last);

  // Told late, the end of the return before is none of these cards.
  await act(async () => listIsBack(MADE_AT));
  expect(all()).toEqual(last);
  await act(async () => cardsLeft(MADE_AT));
  expect(all()).toEqual({ ...last, left: true });
  await act(async () => listIsBack(MADE_AT));
  expect(all()).toBeNull();
});

test('cards taken away on their way to another count as stopped there', async () => {
  await show();
  await touch();
  await act(async () => cardsAt(MADE_AT, { front: '3', stopped: '2' }));

  await act(async () => cardsHeld(MADE_AT));
  expect(all()).toMatchObject({ front: '3', stopped: '3', left: false });

  // The finger brought them back.
  await act(async () => cardsAt(MADE_AT, { front: '4', stopped: '3' }));
  await act(async () => cardsLeft(MADE_AT));
  expect(all()).toMatchObject({ front: '4', stopped: '4', left: true });
});

test('the cards of an edition know nothing of those of another over them', async () => {
  await show();
  await touch();

  await act(async () => cardsAt(OTHER, { front: '7', stopped: '7' }));
  expect(all(OTHER)).toEqual({ ...OPENED, touched: null, grew: 0, front: '7', stopped: '7' });
  await act(async () => cardsLeft(OTHER));
  await act(async () => listIsBack(OTHER));

  expect([all(), all(OTHER)]).toEqual([OPENED, null]);
});

test('a list takes what it knew of its cards with it, and none is kept without one', async () => {
  await show();
  await touch();
  // The same edition, on two pages of the stack.
  const other = listDrawn(MADE_AT);
  await act(async () => lists[0]!());
  expect(all()).toEqual(OPENED);
  await act(async () => other());
  expect(all()).toBeNull();

  await act(async () => cardsAt(MADE_AT, { front: '8', stopped: '8' }));
  await act(async () => cardsLeft(MADE_AT));
  expect(all()).toBeNull();
});

test('a line is drawn again only for what it reads', async () => {
  const onDrawn = jest.fn();
  await render(
    <Profiler id="line" onRender={onDrawn}>
      <Aims of="2" />
    </Profiler>,
  );
  await touch();
  await act(async () => cardsAt(MADE_AT, { front: '2', stopped: '2' }));
  expect(onDrawn).toHaveBeenCalledTimes(1);

  await act(async () => cardsAt(MADE_AT, { front: '3', stopped: '2' }));
  expect(screen.getByText('elsewhere')).toBeVisible();
  await act(async () => cardsAt(MADE_AT, { front: '4', stopped: '4' }));
  expect(onDrawn).toHaveBeenCalledTimes(2);
});
