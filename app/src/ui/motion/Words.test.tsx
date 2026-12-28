// A text that enters word after word (hundredth-item design D9), on the real engine of Reanimated. jest
// plays no CSS animation: what is checked is the movement the engine is given, and what is there without.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Profiler } from 'react';
import { StyleSheet, Text } from 'react-native';

import { drawnStyle, givenAnimation } from '@/testing/motion';
import { resetSettings, tellSetting } from '@/testing/settings';

import { entranceOf } from './movements';
import { Words } from './Words';

jest.unmock('react-native-reanimated');

const SENTENCE = "Cent choses que tu n'as plus besoin de retenir.";
const write = (text: string) => <Text testID="written">{text}</Text>;
const written = () => screen.getAllByTestId('written').map(({ children }) => children.join(''));
const words = () => screen.queryAllByTestId('word');

beforeEach(resetSettings);

test('the words enter one after the other, from their own moment on', async () => {
  await render(<Words text={SENTENCE} wait={800} write={write} />);

  expect(words()).toHaveLength(9);
  // The space of a word goes with it: iOS measures one that does not break.
  expect(written().join('')).toBe(SENTENCE.replaceAll(' ', '\u00a0'));
  // Each its turn, up to the last: the cascade of an `Entrance` would stop at the sixth.
  expect(words().map((word) => givenAnimation(word)!.animationDelay)).toEqual([
    800, 845, 890, 935, 980, 1_025, 1_070, 1_115, 1_160,
  ]);
  expect(givenAnimation(words()[0]!)).toMatchObject(entranceOf('content', 0, false, 800));
});

test('a number keeps its figures together', async () => {
  await render(<Words text={'10\u00a0000 choses'} wait={0} write={write} />);

  expect(written()).toEqual(['10\u00a0000\u00a0', 'choses']);
});

// Reanimated is given a movement once React has drawn the view, and lays its first image over the next
// drawing: drawn once, the words would be seen for an image, then wait for their turn, unseen.
test('they are unseen in their first drawing, which a second follows at once', async () => {
  const phases: string[] = [];
  await render(
    <Profiler id="words" onRender={(_, phase) => phases.push(phase)}>
      <Words text="Deux cents." wait={500} write={write} />
    </Profiler>,
  );

  expect(phases).toEqual(['mount', 'nested-update']);
  expect(StyleSheet.flatten(screen.getByTestId('words').props.style).opacity).toBe(1);
});

test('if nothing plays, the whole text is there', async () => {
  await render(<Words text={SENTENCE} wait={800} write={write} />);

  for (const word of words()) {
    expect(word).toBeVisible();
    const { opacity, transform } = drawnStyle(word);
    expect([opacity, transform]).toEqual([undefined, undefined]);
  }
});

test('with reduced motion it is one text, there at once', async () => {
  const sentence = <Words key="sentence" text={SENTENCE} wait={800} write={write} />;
  const { rerender } = await render(sentence);
  expect(words()).toHaveLength(9);
  await act(async () => tellSetting('reduceMotionChanged', true));
  expect(words()).toHaveLength(0);
  expect(written()).toEqual([SENTENCE]);

  // The setting known before it is drawn.
  await rerender(
    <>
      {sentence}
      <Words text="Cent." wait={500} write={write} />
    </>,
  );
  expect(words()).toHaveLength(0);
  expect(written()).toContain('Cent.');
});

/** iOS says how wide the row is, then each of its words. */
async function laidOut(room: number, widths: number[]): Promise<void> {
  const tell = (view: ReturnType<typeof screen.getByTestId>, width: number) =>
    fireEvent(view, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height: 22 } } });
  await tell(screen.getByTestId('words'), room);
  for (const [order, word] of words().entries()) {
    await tell(word, widths[order]!);
  }
}
/** What the row leaves empty on each of its sides. */
const sides = () => StyleSheet.flatten(screen.getByTestId('words').props.style).paddingHorizontal;
// « Cent choses que tu n'as plus besoin de retenir. », at some eight points a letter.
const WIDTHS = [40, 56, 32, 24, 40, 40, 56, 24, 64];

test('« retenir. » is not left alone on the last line: the lines are about as long', async () => {
  await render(<Words text={SENTENCE} wait={800} write={write} />);
  expect(sides()).toBe(0);
  const before = words().map((word) => givenAnimation(word));

  await laidOut(320, WIDTHS);
  // 192 points, « Cent choses que tu n'as », then 184: in 320, the last line would be « retenir. ».
  const row = 320 - 2 * Number(sides());
  expect(row).toBeGreaterThanOrEqual(192);
  expect(row).toBeLessThan(192 + 40);
  // None enters again.
  expect(words().map((word) => givenAnimation(word))).toEqual(before);

  // In a wider row: all on one line, in its whole width.
  await laidOut(800, WIDTHS);
  expect(sides()).toBe(0);
});
