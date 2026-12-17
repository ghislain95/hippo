// Pas à pas on its own (design D5), under a Modal that behaves as iOS's: React Native keeps an iOS
// modal's content mounted after `visible` turns false, until the native `onDismiss`
// (`Libraries/Modal/Modal.js`, `isRendered`), which may never come. React Native's jest mock
// unmounts it at once instead, so the screen tests alone cannot prove the release on the device.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import recipeExample from '../../../../../docs/prompt/schemas/examples/recipe.json';
import { CookingMode } from './CookingMode';

jest.mock('react-native/Libraries/Modal/Modal', () => ({
  __esModule: true,
  // Its content stays drawn whatever `visible` says, as on iOS before `onDismiss`.
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(() => Promise.resolve()),
  deactivateKeepAwake: jest.fn(() => Promise.resolve()),
}));

type KeepAwake = { activateKeepAwakeAsync: jest.Mock; deactivateKeepAwake: jest.Mock };
const keepAwake = () => jest.requireMock<KeepAwake>('expo-keep-awake');

/** Each call keeping the screen awake or letting it sleep, in order. */
function keepAwakeCalls(): string[] {
  const { activateKeepAwakeAsync: on, deactivateKeepAwake: off } = keepAwake();
  return [
    ...on.mock.calls.map(([tag], i) => ({
      call: `activate ${tag}`,
      at: on.mock.invocationCallOrder[i]!,
    })),
    ...off.mock.calls.map(([tag], i) => ({
      call: `deactivate ${tag}`,
      at: off.mock.invocationCallOrder[i]!,
    })),
  ]
    .sort((a, b) => a.at - b.at)
    .map(({ call }) => call);
}

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function cooking(visible: boolean, steps: readonly string[] = recipeExample.fiche.steps) {
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <CookingMode
        visible={visible}
        ingredients={recipeExample.fiche.ingredients}
        steps={steps}
        portions={{ written: null, servings: null, chosen: 1 }}
        onPortions={() => undefined}
        factor={1}
        editsOf={() => []}
        ticked={new Set()}
        onToggle={() => undefined}
        onClose={() => undefined}
      />
    </SafeAreaProvider>
  );
}

const title = () => screen.getByRole('header').props.children as string;

async function next(times: number): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await fireEvent.press(screen.getByRole('button', { name: 'Suivante' }));
  }
}

beforeEach(() => {
  keepAwake().activateKeepAwakeAsync.mockClear();
  keepAwake().deactivateKeepAwake.mockClear();
});

describe('Pas à pas holds the screen awake while it is shown, as iOS presents it', () => {
  test('hiding the mode releases the screen while its content is still mounted', async () => {
    const { rerender, unmount } = await render(cooking(true));
    expect(keepAwakeCalls()).toEqual(['activate hippo-cooking']);

    await rerender(cooking(false));
    expect(screen.getByTestId('cooking-mode')).toBeTruthy();
    expect(keepAwakeCalls()).toEqual(['activate hippo-cooking', 'deactivate hippo-cooking']);

    await unmount();
    expect(keepAwakeCalls()).toEqual(['activate hippo-cooking', 'deactivate hippo-cooking']);
  });

  test('unmounting the mode while shown releases the screen', async () => {
    const { unmount } = await render(cooking(true));

    await act(async () => unmount());

    expect(keepAwakeCalls()).toEqual(['activate hippo-cooking', 'deactivate hippo-cooking']);
  });

  test('each opening starts on the ingredients', async () => {
    const { rerender } = await render(cooking(true));
    await next(2);
    expect(title()).toBe('Étape 2 sur 3');

    await rerender(cooking(false));
    await rerender(cooking(true));

    expect(title()).toBe('Ingrédients');
    expect(keepAwakeCalls()).toEqual([
      'activate hippo-cooking',
      'deactivate hippo-cooking',
      'activate hippo-cooking',
    ]);
  });

  test('a page beyond the steps of a new fiche shows its last step', async () => {
    const { rerender } = await render(cooking(true));
    await next(3);
    expect(title()).toBe('Étape 3 sur 3');

    await rerender(cooking(true, ['Une seule étape.']));

    expect(title()).toBe('Étape 1 sur 1');
    expect(screen.getByText('Une seule étape.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Terminé' })).toBeVisible();
  });
});
