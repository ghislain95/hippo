// The segmented choice (settings design D7, capture-and-states design D3).
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { setFontScale } from '@/features/library/__fixtures__/entries';
import { styleOf } from '@/testing/renderApp';

import { symbolsOf } from './__fixtures__/state';
import { ChoiceSegment, type SegmentOption } from './ChoiceSegment';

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

beforeEach(() => setFontScale(1));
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
