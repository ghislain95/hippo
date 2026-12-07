// The colouring of code blocks on the fiche (fiche-templates design D7 to D9), on the app's real
// routes: the code shown, selected and copied is the stored one, coloured by its language.
import { getDefaultNormalizer, screen, within } from 'expo-router/testing-library';
import * as ReactNative from 'react-native';

import { anAnalysedItem, openFiche, techArticleFiche } from '@/features/fiche/__fixtures__/fiche';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { allTexts, clipboardTexts, press, styleOf } from '@/testing/renderApp';
import { themeFor } from '@/ui/theme/theme';

/** Compares a text as stored: spaces, tabs and line breaks kept. */
const verbatim = { normalizer: getDefaultNormalizer({ trim: false, collapseWhitespace: false }) };

// The appearance iOS reports, read by useColorScheme.
let mockColorScheme: 'light' | 'dark' = 'light';

beforeEach(() => {
  mockColorScheme = 'light';
  jest.spyOn(ReactNative, 'useColorScheme').mockImplementation(() => mockColorScheme);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

type Block = { language: string; code: string; caption?: string | null };

/** A tech_article whose detail section holds `blocks`. */
function withBlocks(...blocks: Block[]) {
  const fiche = techArticleFiche();
  const [detail] = fiche.details;
  return anAnalysedItem(
    { ...fiche, details: [{ ...detail, code: blocks.map((b) => ({ caption: null, ...b })) }] },
    { title: 'Spring Boot 3.2' },
  );
}

/** The text of the code of the block in `language`: the stored code, verbatim. */
function codeText(language: string, code: string) {
  const block = screen
    .getAllByTestId('code-block')
    .find((b) => within(b).queryByText(language) !== null);
  if (block === undefined) {
    throw new Error(`No code block in ${language}`);
  }
  return within(block).getByText(code, verbatim);
}

/** The colour `fragment` is drawn in, inside the code text: its span's, else the text's. */
function colourOf(text: ReturnType<typeof codeText>, fragment: string): unknown {
  const span = within(text).queryByText(fragment);
  return styleOf(span ?? text).color ?? styleOf(text).color;
}

const go = '// ok\nfunc main() { return "x" }';

describe('Code is coloured by its language', () => {
  test('A Go block is coloured and unchanged', async () => {
    await openFiche([withBlocks({ language: 'go', code: go })]);
    const text = codeText('go', go);
    const textColour = themeFor('light').colors.text;

    expect(text).toBeVisible();
    expect(text.props.selectable).toBe(true);
    expect(styleOf(text).color).toBe(textColour);
    for (const fragment of ['func', '"x"', '// ok']) {
      const colour = colourOf(text, fragment);
      expect([fragment, colour]).not.toEqual([fragment, textColour]);
      expect(typeof colour).toBe('string');
    }
  });

  test('A block in an unknown language is plain', async () => {
    const plainCode = 'func main() { return "x" } // ok\n\tdone\n';
    const unknownCode = '++++[>++<-]>. // "x"';
    await openFiche([
      withBlocks(
        { language: 'text', code: plainCode },
        { language: 'brainfuck', code: unknownCode },
      ),
    ]);
    const textColour = themeFor('light').colors.text;

    for (const [language, code] of [
      ['text', plainCode],
      ['brainfuck', unknownCode],
    ] as const) {
      const text = codeText(language, code);
      expect(text).toBeVisible();
      for (const node of allTexts(text)) {
        expect(styleOf(node).color ?? textColour).toBe(textColour);
      }
    }
  });

  test('Copier copies the exact code of a coloured block', async () => {
    const code =
      'public class Main {\r\n  // ok\n\tString s = "x"; int n = 42;\n  @Override void run() {}\n}\n';
    await openFiche([withBlocks({ language: 'java', code })]);
    const text = codeText('java', code);
    expect(colourOf(text, 'public')).not.toBe(themeFor('light').colors.text);

    const block = screen.getByTestId('code-block');
    await press(within(block).getByRole('button', { name: 'Copier le code' }));

    expect(clipboardTexts()).toEqual([code]);
  });

  test('The colours follow the theme', async () => {
    const seen: Record<'light' | 'dark', unknown> = { light: null, dark: null };
    // Each opening starts the app anew (renderApp); afterEach closes both copies.
    for (const scheme of ['light', 'dark'] as const) {
      mockColorScheme = scheme;
      await openFiche([withBlocks({ language: 'go', code: go })]);
      const text = codeText('go', go);
      const textColour = themeFor(scheme).colors.text;

      expect(styleOf(text).color).toBe(textColour);
      seen[scheme] = colourOf(text, 'func');
      expect(seen[scheme]).not.toBe(textColour);
    }

    expect(seen.dark).not.toBe(seen.light);
  });
});
