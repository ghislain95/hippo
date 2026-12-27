import { act, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Dimensions } from 'react-native';

import { TagChoices } from '@/features/classification/sheet/TagChoices';
import { SourceTag } from '@/features/edition/SourceTag';
import { sentencesOf } from '@/features/edition/stories';
import { ResumeOffer } from '@/features/fiche/ResumeOffer';
import { StepsHeader } from '@/features/fiche/templates/StepsHeader';
import { anEditionStory } from '@/features/offline/__fixtures__/builders';
import type { ReviewEntry } from '@/features/offline/queries';
import { ReviewTags } from '@/features/review/ReviewParts';
import { styleOf } from '@/testing/renderApp';

import { Badge } from './Badge';
import { Chip } from './Chip';
import tokens from './theme/tokens.json';

const { card, pill } = tokens.radius;
const window = Dimensions.get('window');
const setFontScale = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale } }));
const nothing = () => undefined;

const LONG = 'Un nom fictif assez long pour deux lignes';

/** Every pill of the app that bears a text of any length. */
const pills: Record<string, ReactElement> = {
  'a chip': <Chip label={LONG} onPress={nothing} />,
  'a badge': <Badge label={LONG} color="warning" />,
  'a tag chosen in « Ranger »': (
    <TagChoices
      chosen={[LONG]}
      existing={[]}
      created={null}
      missing={false}
      onAdd={nothing}
      onTakeOut={nothing}
      disabled={false}
    />
  ),
  'a tag of the review': <ReviewTags entry={{ tags: [{ id: 1, name: LONG }] } as ReviewEntry} />,
  '« Pas à pas »': <StepsHeader label={LONG} openLabel={LONG} onOpen={nothing} />,
  'the medium of a sentence': (
    <SourceTag
      sentence={
        sentencesOf(
          anEditionStory({
            articles: [
              { media: LONG, title: 'Titre', url: 'https://octet.example/a', link_only: false },
            ],
          }),
        )[0]!
      }
      onPress={nothing}
    />
  ),
  '« Reprendre à N % »': <ResumeOffer percent={40} onResume={nothing} onDismiss={nothing} />,
};

/** The corners of what is drawn around a text. */
function cornersAround(text: string | RegExp) {
  let node = screen.getByText(text).parent;
  while (node !== null && styleOf(node).borderRadius === undefined) {
    node = node.parent;
  }
  return node === null ? undefined : styleOf(node).borderRadius;
}

afterEach(() => setFontScale(window.fontScale));

// At the largest text size, on the simulator, the round ends of a pill cut the first letters of its
// two lines.
test.each(Object.keys(pills))('The corners of %s leave its text whole', async (name) => {
  await render(pills[name]!);
  const text = name.includes('N %') ? /^Reprendre/ : LONG;

  await setFontScale(1.353);
  expect(cornersAround(text)).toBe(pill);
  await setFontScale(1.786);
  expect(cornersAround(text)).toBe(card);
  await setFontScale(3.571);
  expect(cornersAround(text)).toBe(card);
});
