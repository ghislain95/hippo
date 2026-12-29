// The table of contents and the page cannot drift apart (fiche-redesign design D5): on each example
// of docs/prompt/schemas/examples, each part the fiche shows is an anchor, under the key and in the
// order of the outline the « Sommaire » lists.
import { screen, within } from 'expo-router/testing-library';

import {
  anAnalysedItem,
  EXAMPLES,
  openFiche,
  type ExampleName,
} from '@/features/fiche/__fixtures__/fiche';
import { aPassage } from '@/features/offline/__fixtures__/builders';
import { shownFiche } from '@/features/offline/passages';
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

test.each<[ExampleName, string]>([
  ['tech_article', 'details/0/body'],
  ['generic', 'sections/0/body'],
  ['note', 'extra_sections/0/body'],
])(
  'a section emptied by the user keeps its title and leaves the « Sommaire » (%s)',
  async (name, path) => {
    const example = EXAMPLES[name];
    const text = 'Le seul texte de sa section.';
    const [member] = path.split('/') as [string];
    const sections = [
      { heading: 'Vidée', body: text },
      { heading: 'Suite', body: 'Un autre texte.' },
    ];
    const item = anAnalysedItem({ ...example, [member]: sections }, { title: 'Exemple' });
    const removed = aPassage(item, { path, text }, null, { change: 'removed' });
    const changed = { ...item, passages: [removed] };

    await openFiche([changed]);

    const listed = outlineOf(templateFor(shownFiche(changed).fiche)).sections;
    // What puts it back stays at hand (RG-164).
    expect(anchors().filter(({ title }) => title !== 'Vidée')).toEqual(listed);
    expect(anchors().map(({ title }) => title)).toContain('Vidée');
    expect(screen.getByLabelText('Passage retiré')).toBeVisible();
    expect(listed.map(({ title }) => title)).not.toContain('Vidée');
    expect(listed.map(({ title }) => title)).toContain('Suite');
  },
);

test('an essential emptied by the user leaves its title and the line that puts it back', async () => {
  const item = anAnalysedItem(EXAMPLES.tip, { title: 'Exemple' });
  const removed = aPassage(item, { path: 'tip', text: EXAMPLES.tip.tip }, null, {
    change: 'removed',
  });

  await openFiche([{ ...item, passages: [removed] }]);

  const lead = within(screen.getByTestId('fiche-lead'));
  expect(lead.getByRole('header', { name: 'Astuce' })).toBeVisible();
  expect(lead.getByLabelText('Passage retiré')).toBeVisible();
  expect(anchors().length).toBeGreaterThan(0);
});
