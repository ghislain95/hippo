// The segmented choice (settings design D7, capture-and-states design D3).
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import { setFontScale } from '@/features/library/__fixtures__/entries';
import { styleOf } from '@/testing/renderApp';
import { resetSettings, tellSetting } from '@/testing/settings';

import { symbolsOf } from './__fixtures__/state';
import { ChoiceSegment, type SegmentOption } from './ChoiceSegment';
import { movements } from './motion/movements';
import tokens from './theme/tokens.json';

const PLAIN: SegmentOption<'link' | 'note'>[] = [
  { value: 'link', label: 'Lien' },
  { value: 'note', label: 'Note' },
];
const WITH_ICONS = PLAIN.map((option) => ({
  ...option,
  icon: option.value === 'link' ? ('link' as const) : ('note.text' as const),
}));

const show = (options: typeof PLAIN, onChange = jest.fn()) =>
  render(<ChoiceSegment label="Forme" options={options} selected="link" onChange={onChange} />);
const tab = (name: string) => screen.getByRole('tab', { name });
const direction = () => styleOf(screen.getByTestId('choice-segment')).flexDirection;

beforeEach(() => {
  setFontScale(1);
  resetSettings();
});
afterEach(() => setFontScale());

test('an option shows its icon before its label, which VoiceOver reads alone', async () => {
  const onChange = jest.fn();
  await show(WITH_ICONS, onChange);

  expect([tab('Lien'), tab('Note')].map(symbolsOf)).toEqual([['link'], ['note.text']]);
  await fireEvent.press(tab('Note'));
  expect(onChange).toHaveBeenCalledWith('note');
});

test('an option without an icon draws its label alone', async () => {
  await show(PLAIN);
  expect(symbolsOf(tab('Lien'))).toEqual([]);
  expect(styleOf(tab('Lien')).flexDirection).toBeUndefined();
});

test('a label that would take two lines puts the options one under the other, icons kept', async () => {
  await show(WITH_ICONS);
  expect(direction()).toBe('row');

  await fireEvent(within(tab('Note')).getByText('Note'), 'textLayout', {
    nativeEvent: { lines: [{}, {}] },
  });

  expect(direction()).toBe('column');
  expect(symbolsOf(tab('Note'))).toEqual(['note.text']);
});

describe('The plate of the chosen option', () => {
  const plate = () => screen.queryByTestId('choice-plate');
  const shown = (selected: 'link' | 'note') => (
    <ChoiceSegment label="Forme" options={PLAIN} selected={selected} onChange={jest.fn()} />
  );
  const lay = (name: string, layout: object) =>
    fireEvent(tab(name), 'layout', { nativeEvent: { layout } });
  const layAll = async (height = 44) => {
    await lay('Lien', { x: 2, y: 2, width: 100, height });
    await lay('Note', { x: 104, y: 2, width: 100, height });
  };
  const { surface } = tokens.colors.light;

  test('is drawn by the option itself until all are laid out, then once, under them', async () => {
    await render(shown('link'));
    expect(plate()).toBeNull();
    expect(styleOf(tab('Lien')).backgroundColor).toBe(surface);

    await layAll();
    expect(styleOf(tab('Lien')).backgroundColor).toBeUndefined();
    expect(styleOf(plate()!)).toMatchObject({ backgroundColor: surface, width: 100, height: 44 });
    expect(screen.getByTestId('choice-segment').children[0]).toBe(plate());
  });

  test('The plate of a segmented choice slides', async () => {
    await render(shown('link'));
    await layAll();
    const before = plate();
    const borders = () => [tab('Lien'), tab('Note')].map((one) => styleOf(one).borderWidth);
    expect(new Set(borders()).size).toBe(1);

    await screen.rerender(shown('note'));
    expect(tab('Note')).toBeSelected();
    expect(plate()).toBe(before);
    expect(styleOf(plate()!)).toMatchObject({
      transform: [{ translateX: 104 }, { translateY: 2 }],
      transitionDuration: movements.move.duration,
    });
    expect(new Set(borders()).size).toBe(1);
  });

  test('with reduced motion, it is under the option chosen at once', async () => {
    await render(shown('link'));
    await act(async () => tellSetting('reduceMotionChanged', true));
    await layAll();
    await screen.rerender(shown('note'));

    expect(styleOf(plate()!).transform).toEqual([{ translateX: 104 }, { translateY: 2 }]);
    expect(styleOf(plate()!)).not.toHaveProperty('transitionDuration');
  });

  test('is another one, at its place, once the options are laid out anew', async () => {
    await render(shown('note'));
    await layAll();
    const before = plate();
    await layAll(60);

    expect(plate()).not.toBe(before);
    expect(styleOf(plate()!).height).toBe(60);
  });
});
