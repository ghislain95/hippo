import { isOpenable } from './links';

test.each([
  ['https://exemple.test/a', true],
  ['http://exemple.test', true],
  ['HTTPS://EXEMPLE.TEST', true],
  ['javascript:alert(1)', false],
  ['tel:15', false],
  ['file:///etc/hosts', false],
  ['exemple.test', false],
  [' https://exemple.test', false],
  ['x-https://exemple.test', false],
  ['', false],
])('« %s »: %s', (url, openable) => {
  expect(isOpenable(url)).toBe(openable);
});
