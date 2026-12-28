import { hippoTitleOf, titleWriteOf } from './titleWrites';

const HIPPO = 'Pain  sans\u00a0pétrissage';
const hippos = { title: HIPPO, given_title: null };
const mine = { title: 'Le pain du dimanche', given_title: HIPPO };

test.each([
  ['another one is written, cleaned', ' Un \n pain ', hippos, 'Un pain'],
  ['the same words are not', 'Pain sans pétrissage', hippos, undefined],
  ['those of the user neither', 'Le  pain du dimanche', mine, undefined],
  ['those of Hippo put his title back', 'Pain sans pétrissage', mine, null],
])('%s', (_what, words, item, expected) => {
  expect(titleWriteOf(words, item)).toBe(expected);
});

test('an older server says nothing of the title of Hippo', () => {
  expect(hippoTitleOf({} as { given_title: string | null })).toBeNull();
});
