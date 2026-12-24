// What the answer to a removal says (RG-102, RG-143, RG-144): the same words for a link and for what
// was found on the web. Pure.
import { removalAlertOf, wasRemoved } from './removal';

describe('What a removal says', () => {
  test('nothing once it is gone, now or before', () => {
    expect(removalAlertOf({ kind: 'done', data: undefined })).toBeNull();
    expect(removalAlertOf({ kind: 'gone' })).toBeNull();
    expect(removalAlertOf({ kind: 'busy' })).toBeNull();
  });

  test('it is gone once the server removed it, or did not hold it any more', () => {
    expect(wasRemoved({ kind: 'done', data: undefined })).toBe(true);
    expect(wasRemoved({ kind: 'gone' })).toBe(true);
    expect(wasRemoved({ kind: 'noAnswer' })).toBe(false);
    expect(wasRemoved({ kind: 'refused', status: 500, type: null, detail: null })).toBe(false);
  });

  test('that it could not be done without answer', () => {
    expect(removalAlertOf({ kind: 'noAnswer' })).toEqual({
      title: 'Retrait impossible : serveur injoignable. Réessaie avec le réseau.',
    });
  });

  test('the refusal of the server, as the other network actions say it', () => {
    expect(removalAlertOf({ kind: 'tokenRefused' })?.title).toBe('Accès refusé');
    expect(removalAlertOf({ kind: 'refused', status: 500, type: null, detail: null })?.title).toBe(
      'Hippo a refusé',
    );
  });
});
