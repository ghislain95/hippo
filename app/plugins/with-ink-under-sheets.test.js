/**
 * @jest-environment node
 */
const { execFileSync } = require('node:child_process');

const appConfig = require('../app.config').default;
const withInkUnderSheets = require('./with-ink-under-sheets');

const { keepInk } = withInkUnderSheets;

/** What `expo prebuild` starts from, in the version installed. */
const appDelegate = () =>
  execFileSync(
    'tar',
    ['-xzOf', require.resolve('expo/template.tgz'), 'package/ios/HelloWorld/AppDelegate.swift'],
    { encoding: 'utf8' },
  );

const LINE = 'UIImageView.appearance().tintAdjustmentMode = .normal';

describe('The drawings keep their colours under a sheet', () => {
  test('the build has the plugin', () => {
    const { plugins } = appConfig({ config: { name: 'Hippo', slug: 'hippo' } });

    expect(plugins).toContain('./plugins/with-ink-under-sheets');
  });

  test('it writes into the file Expo gives it', async () => {
    const config = withInkUnderSheets({ name: 'Hippo', slug: 'hippo' });
    const { modResults } = await config.mods.ios.appDelegate({
      modRequest: {},
      modResults: { contents: appDelegate() },
    });

    expect(modResults.contents).toBe(keepInk(appDelegate()));
    expect(modResults.contents).toContain(LINE);
  });

  test('the line goes at the launch, before React Native', () => {
    const lines = keepInk(appDelegate())
      .split('\n')
      .map((line) => line.trim());

    const at = lines.indexOf(LINE);
    expect(at).toBeGreaterThan(lines.findIndex((line) => line.includes('didFinishLaunching')));
    expect(at).toBeLessThan(lines.findIndex((line) => line.includes('ExpoReactNativeFactory(')));
  });

  test('nothing else changes, and a second build does not add it again', () => {
    const source = appDelegate();
    const kept = keepInk(source);

    expect(kept.split('\n').filter((line) => line.trim() !== LINE)).toEqual(source.split('\n'));
    expect(keepInk(kept)).toBe(kept);
  });

  test('a build stops when Expo has changed the file, instead of losing the colours', () => {
    expect(() => keepInk('final class AppDelegate {}')).toThrow('with-ink-under-sheets');
  });
});
