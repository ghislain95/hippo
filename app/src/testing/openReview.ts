// The review opened as the user does, from the scene of Aujourd'hui (rising-sea). Imported by tests only.
import { Dimensions } from 'react-native';

import { COVERS_MS, FALLS_MS, risesFor } from '@/features/review/opening/seaClock';

import { inTab, press, settle } from './renderApp';

/** Lets the sea pass, one phase at a time: each has its time once it is drawn. */
export async function letSeaPass(): Promise<void> {
  await settle(risesFor(Dimensions.get('window')));
  await settle(COVERS_MS);
  await settle(FALLS_MS);
}

/** Presses « Faire la revue », or the button of the scene of this name, and waits for what it opens. */
export async function openReview(name: string | RegExp = /^Faire la revue/): Promise<void> {
  await press(inTab('today').getByRole('button', { name }));
  await letSeaPass();
}
