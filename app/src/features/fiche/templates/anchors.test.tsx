// The table of contents and the page cannot drift apart (fiche-redesign design D5): on each example
// of docs/prompt/schemas/examples, each part the fiche shows is an anchor, under the key and in the
// order of the outline the « Sommaire » lists.
import { screen } from 'expo-router/testing-library';

import {
  anAnalysedItem,
  EXAMPLES,
  openFiche,
  type ExampleName,
} from '@/features/fiche/__fixtures__/fiche';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { textOf } from '@/testing/renderApp';

import { outlineOf } from './outline';
import { templateFor } from './templateFor';

afterEach(tearDown);

const ANCHOR = 'fiche-anchor-';

/** The parts of the template that can be gone to, in the order they are drawn: key, then title. */
const anchors = () =>
  screen
    .getByTestId('fiche-template')
    .queryAll(({ props }) => String(props.testID ?? '').startsWith(ANCHOR))
    .map((anchor) => ({
      key: String(anchor.props.testID).slice(ANCHOR.length),
      title: textOf(
        anchor.queryAll(
          (node) => node.type === 'Text' && node.props.accessibilityRole === 'header',
        )[0]!,
      ),
    }));

const EXTRA = [
  { heading: 'Compatibilité', body: 'Demande Java 21 au moins.' },
  { heading: 'Compatibilité', body: 'Et Go 1.25.' },
];

test.each(Object.keys(EXAMPLES) as ExampleName[])(
  'the anchors drawn are the sections of the outline (%s)',
  async (name) => {
    const fiche =
      name === 'tech_article' || name === 'generic'
        ? EXAMPLES[name]
        : { ...EXAMPLES[name], extra_sections: EXTRA };
    await openFiche([anAnalysedItem(fiche, { title: 'Exemple' })]);

    const { sections } = outlineOf(templateFor(fiche));
    expect(sections.length).toBeGreaterThan(0);
    expect(anchors()).toEqual(sections);
    // Side by side in one column: the place of each is one addition away (D5).
    const template = screen.getByTestId('fiche-template');
    for (const { key } of sections) {
      expect(screen.getByTestId(`${ANCHOR}${key}`).parent).toBe(template);
    }
  },
);
