// Which controls of the app a drop of ink spreads in, and what it leaves of what is written there
// (touch-and-depth design D1). The drop itself: `ui/motion/InkDrop.test.tsx`.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// Before the rest: it replaces the native menus, which jest does not draw.
import { styleOf } from '@/testing/renderApp';

import { LinkForm } from '@/features/capture/LinkForm';
import { ArticleLink } from '@/features/edition/ArticleLink';
import { ArticleRow } from '@/features/edition/ArticleRow';
import { StoryPager } from '@/features/edition/StoryPager';
import { RemoveFoot } from '@/features/fiche/AddedBlock';
import { ItemImage } from '@/features/fiche/ItemImage';
import { ResumeOffer } from '@/features/fiche/ResumeOffer';
import { StepMode } from '@/features/fiche/templates/StepMode';
import { StepsHeader } from '@/features/fiche/templates/StepsHeader';
import { WebSupplement } from '@/features/fiche/WebSupplement';
import { FollowRow } from '@/features/follow/FollowRow';
import { FollowsScreen } from '@/features/follow/FollowsScreen';
import {
  aFollow,
  aFollowStep,
  anEdition,
  anEditionStory,
  anItem,
  aWebSupplement,
  genericFiche,
  lastPage,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { setUp, tearDown } from '@/features/offline/__fixtures__/harness';
import type { FicheEntry, LibraryEntry } from '@/features/offline/queries';
import { FailureRow } from '@/features/settings/FailureRow';
import { CheckRow } from '@/features/shopping/CheckRow';
import { RecipeShopping } from '@/features/shopping/RecipeShopping';
import { blend } from '@/testing/blend';
import { resetReducedMotion } from '@/testing/motion';
import { holdPress, liftPress, takeByScroll, wait } from '@/testing/press';
import { Button } from '@/ui/Button';
import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import { categoryFill, contrast } from '@/ui/colour';
import { BarAction } from '@/ui/glass/BarAction';
import { BarButton } from '@/ui/glass/BarButton';
import { dropOf } from '@/ui/motion/movements';
import { INK, ON_PICTURE } from '@/ui/onPicture';
import tokens from '@/ui/theme/tokens.json';
import { themeFor, type TextColorName } from '@/ui/theme/theme';

import { drawEntries } from './__fixtures__/entries';
import { DiveCard } from './dive/DiveCard';
import { CategoryTile } from './shelves/CategoryTile';

const nothing = () => undefined;
const hidden = { includeHiddenElements: true };
const drops = () => screen.queryAllByTestId('ink-drop', hidden);
const dropColour = () => styleOf(screen.getByTestId('ink-drop-circle', hidden)).backgroundColor;

beforeEach(resetReducedMotion);

afterEach(async () => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  await tearDown();
});

const LORME = anEditionStory({ id: 1, title: 'Lorme' });
const EDITION = anEdition('2026-12-16', { general: [LORME] });
const ARTICLE = LORME.articles[0]!;
const PAGES = [{ key: 'a', title: 'Étape 1 sur 1', reached: 1, draw: () => null }];

/** Everything the design lists, each as the app draws it, under its name. */
const FADES: Record<string, ReactElement> = {
  'the pager of an event': (
    <StoryPager
      walk={{ place: 2, count: 3, previous: LORME, next: LORME }}
      onGo={nothing}
      height={80}
      onHeight={nothing}
    />
  ),
  'the foot of an added block': (
    <RemoveFoot label="Retirer" offline={false} busy={false} pending={false} onPress={nothing} />
  ),
  'an article alone': <ArticleLink named={{ article: ARTICLE, name: 'Octet' }} onOpen={nothing} />,
  'an article of a list': <ArticleRow article={ARTICLE} marked={false} onOpen={nothing} />,
  'a site of the web supplement': (
    <WebSupplement
      entry={
        {
          item: anItem({ fiche: genericFiche('Orane'), web_supplement: aWebSupplement() }),
        } as FicheEntry
      }
      offline={false}
    />
  ),
  '« Fermer » of « Pas à pas »': (
    <StepMode visible pages={PAGES} at={0} onPage={nothing} onClose={nothing} onDone={nothing} />
  ),
  '« Pas à pas »': <StepsHeader label="Pas à pas" openLabel="Ouvrir" onOpen={nothing} />,
  '« Reprendre »': <ResumeOffer percent={45} onResume={nothing} onDismiss={nothing} />,
  'a failure': (
    <FailureRow
      entry={{ id: 'A', title: 'Pain', isPrivate: false, category: null, lastError: null }}
      offline={false}
    />
  ),
  'the list of a recipe': (
    <RecipeShopping
      servings={null}
      chosen={1}
      listed={{ portions: null, factor: 2, lines: [] }}
      onOpen={nothing}
    />
  ),
  '« Suivre »': <FollowRow story={LORME} edition={EDITION} />,
  'the followed events': <FollowsScreen />,
  '« Coller »': (
    <LinkForm
      url=""
      onChangeUrl={nothing}
      urlError={null}
      note=""
      onChangeNote={nothing}
      noteError={null}
      disabled={false}
    />
  ),
  'a bar on glass': <BarButton kind="glass" icon="book" label="Lu" onPress={nothing} />,
  'an action of a bar': (
    <BarAction
      icon="bookmark"
      word="Garder"
      colour="text"
      done={false}
      label="Garder, Lorme"
      hint="Octet, avec sa fiche la nuit prochaine."
      count={0}
      onPress={nothing}
    />
  ),
  'its main action': <BarButton kind="ink" icon="book" label="Terminer" onPress={nothing} />,
};

/** What stands beside these has a surface of its own: only this one of theirs fades. */
const ALONE: Record<string, string> = { '« Fermer » of « Pas à pas »': 'Fermer' };

const METRICS = {
  frame: { x: 0, y: 0, width: 402, height: 874 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const Tile = () => (
  <CategoryTile
    category={{ id: 3, display_icon: 'folder', display_color: '#BC5805' }}
    name="Cuisine"
    count={13}
    wide={false}
    label="Tuile"
    actions={[]}
    onPress={nothing}
  />
);

/** Draws `controls` on a copy that holds « Le pain au levain » and an event followed since another day. */
async function draw(controls: (entry: LibraryEntry) => ReactElement): Promise<void> {
  const h = await setUp();
  h.server.follows.kept = [aFollow({ title: 'Corval', thread: [aFollowStep('2026-12-10')] })];
  h.server.fallback = () =>
    answers.page(lastPage({ items: [anItem({ title: 'Le pain au levain' })] }, 'T1'));
  await h.engine.sync();
  await h.engine.idle();
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  await drawEntries(h, (entry) => (
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>{controls(entry)}</SafeAreaProvider>
    </QueryClientProvider>
  ));
}

/** All of what fades, at once, then a button and a row to tick. */
async function drawAll(): Promise<void> {
  await draw(() => (
    <>
      {Object.entries(FADES).map(([name, control]) => (
        <View key={name} testID={name}>
          {control}
        </View>
      ))}
      <Button label="Témoin" onPress={nothing} />
      <CheckRow checked={false} name="Farine" amount="500 g" first onPress={nothing} />
    </>
  ));
  await screen.findByTestId('follow-row');
  await screen.findByRole('button', { name: /^Suivre/ });
}

describe('What opens something answers with a drop of ink', () => {
  test('What has no surface has no drop', async () => {
    await drawAll();
    // From here only: the copy is read on real timers.
    jest.useFakeTimers();

    for (const name of Object.keys(FADES)) {
      const place = within(screen.getByTestId(name));
      const of = { name: ALONE[name] };
      const controls = [
        ...place.queryAllByRole('button', of),
        ...place.queryAllByRole('link', of),
      ].filter((control) => styleOf(control).transform !== undefined);
      expect([name, controls.length > 0]).toEqual([name, true]);
      for (const control of controls) {
        await holdPress(control);
        // It answers as before.
        expect(styleOf(control).transform).toEqual([{ scale: 0.97 }]);
        expect([name, drops().length]).toEqual([name, 0]);
        // Let go without opening anything.
        await takeByScroll(control);
      }
    }

    // What is ticked keeps React Native's, which has none; where a button of the page has one.
    await holdPress(screen.getByTestId('check-row'));
    expect(drops()).toEqual([]);
    await holdPress(screen.getByRole('button', { name: 'Témoin' }));
    expect(drops()).toHaveLength(1);
  });

  test('What is drawn in its own colour has a drop that is seen on it', async () => {
    const asset = { id: 'A1', mime_type: 'image/png', width: 800, height: 600, size_bytes: 5_000 };
    await draw(() => (
      <>
        <Button label="Principal" onPress={nothing} />
        <Button label="Second" kind="secondary" onPress={nothing} />
        <Button label="Sur l'eau" kind="secondary" ground="dark" onPress={nothing} />
        <Tile />
        <ItemImage asset={asset as never} label="Photo" />
      </>
    ));
    jest.useFakeTimers();
    const { colors, onAction, radius } = themeFor('light');

    for (const [name, colour] of [
      ['Principal', onAction],
      ['Second', colors.text],
      ["Sur l'eau", themeFor('dark').colors.text],
      ['Tuile', categoryFill('#BC5805').on],
      ["Agrandir l'image", ON_PICTURE],
    ] as const) {
      const control = screen.getByRole('button', { name });
      await holdPress(control);
      expect([name, dropColour()]).toEqual([name, colour]);
      // No engine plays it here: it is not seen.
      expect(styleOf(screen.getByTestId('ink-drop-circle', hidden)).opacity).toBe(0);
      expect(styleOf(drops()[0]!).borderRadius).toBe(
        name === 'Tuile' || name === "Agrandir l'image" ? radius.card : radius.control,
      );
      await liftPress(control);
      await wait(500);
    }
  });

  test('A drop leaves what is under it readable', async () => {
    await draw((entry) => (
      <>
        <Button label="Principal" onPress={nothing} />
        <Tile />
        <DiveCard entry={entry} place={{}} />
      </>
    ));
    jest.useFakeTimers();
    /** How much is left of a filled surface under a finger, as its control says. */
    const leftOf = async (name: RegExp) => {
      const control = screen.getByRole('button', { name });
      await holdPress(control);
      const { opacity: left } = styleOf(control);
      await takeByScroll(control);
      return Number(left);
    };
    const left = {
      button: await leftOf(/^Principal$/),
      tile: await leftOf(/^Tuile$/),
      dive: await leftOf(/^Le pain au levain/),
    };
    // Each gives way: what is read is the pressed control.
    expect(Object.values(left).every((part) => part > 0 && part < 1)).toBe(true);

    const { opacity } = (dropOf().animationName as Record<string, { opacity: number }>)['60%']!;
    /** What is seen where `colour` is drawn, under a drop of `ink`. */
    const under = (ink: string, colour: string) => blend(ink, colour, opacity);
    const TEXTS = ['text', 'textMuted', 'accent', 'success', 'warning', 'danger'] as const;

    for (const scheme of ['light', 'dark'] as const) {
      const { colors, onAction } = themeFor(scheme);
      const read = (colour: TextColorName, on: string) =>
        contrast(under(colors.text, colors[colour]), under(colors.text, on));
      // A card or a row, pressed, then a button under a card of « À lire ».
      for (const pressed of [colors.border, colors.soft]) {
        expect(read('text', pressed)).toBeGreaterThanOrEqual(4.5);
        for (const colour of TEXTS) {
          expect(read(colour, pressed)).toBeGreaterThan(3);
        }
      }

      // Pressed, a filled surface is paler, with all it holds: its drop too.
      const onFilled = (part: number, ink: string, text: string, fill: string) => {
        const seen = (colour: string) => blend(under(ink, colour), colors.background, part);
        return contrast(seen(text), seen(fill));
      };
      expect(onFilled(left.button, onAction, onAction, colors.action)).toBeGreaterThanOrEqual(4.5);
      for (const { stored } of CATEGORY_PALETTE) {
        const { fill, on } = categoryFill(stored);
        expect(onFilled(left.tile, on, on, fill)).toBeGreaterThan(3);
      }
      // A cover of « Plonger », white at worst: ivory on the ink laid behind the text.
      expect(INK).toBe(`${tokens.colors.light.text}B8`);
      const written = blend(tokens.colors.light.text, '#FFFFFF', 0xb8 / 0xff);
      expect(onFilled(left.dive, colors.text, ON_PICTURE, written)).toBeGreaterThan(3);
    }
  });
});
