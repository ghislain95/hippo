// The JavaScript of the app in a native build made before the launch screen had its module: the
// present development build, until it is made again (capture-and-states design D1). The package is the
// real one here, and iOS does not have its native half.
import { inTab, renderApp, settle } from '@/testing/renderApp';
import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';

jest.mock('expo-splash-screen', () => jest.requireActual('expo-splash-screen'));
jest.mock('expo', () => {
  const actual = jest.requireActual<typeof import('expo')>('expo');
  const missing: string[] = [];
  return Object.create(actual, {
    missing: { value: missing },
    requireOptionalNativeModule: {
      value: (name: string) => {
        if (name === 'ExpoSplashScreen') {
          missing.push(name);
          return null;
        }
        return actual.requireOptionalNativeModule(name);
      },
    },
  });
});
const { missing } = jest.requireMock<{ missing: string[] }>('expo');

afterEach(tearDown);

test('without the native module, the app starts and reads its copy as before', async () => {
  const app = await renderApp({ content: { items: [anItem({ title: 'Tarte' })] } });
  // By the package itself, and by expo-router, which has a door of its own.
  expect(missing).toEqual(['ExpoSplashScreen', 'ExpoSplashScreen']);
  expect(inTab('today').getByText('Tarte')).toBeVisible();

  // Past the limit too: nothing is asked of the missing module.
  await settle(5_000);
  expect(inTab('today').getByText('Tarte')).toBeVisible();
  expect(app.pathname()).toBe('/');
});

test('without it, a copy that never opens does not fail at the limit', async () => {
  await renderApp({ openDb: () => new Promise<never>(() => undefined) });
  await settle(5_000);
  expect(inTab('today').getByText('Jeudi 3 décembre')).toBeVisible();
});
