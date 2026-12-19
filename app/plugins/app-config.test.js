/**
 * @jest-environment node
 */
const { readFileSync } = require('node:fs');
const path = require('node:path');

const appConfig = require('../app.config').default;

describe('The morning notification needs no paid Apple account (morning-notification design D11)', () => {
  const { plugins } = appConfig({ config: { name: 'Hippo', slug: 'hippo' } });

  test('the notifications plugin adds no APNs entitlement', () => {
    expect(plugins).toContainEqual(['expo-notifications', { enableRemoteNotifications: false }]);
  });

  test('the background task plugin is listed', () => {
    expect(plugins).toContain('expo-background-task');
  });
});

describe('The entry of the app defines the background task first (morning-notification design D4)', () => {
  test('index.ts imports the task before expo-router', () => {
    const entry = readFileSync(path.resolve('index.ts'), 'utf8');
    const imports = [...entry.matchAll(/^import '([^']+)';$/gm)].map((match) => match[1]);

    expect(imports).toEqual(['@/features/notification/morningTask', 'expo-router/entry']);
    expect(require('../package.json').main).toBe('index.ts');
  });
});
