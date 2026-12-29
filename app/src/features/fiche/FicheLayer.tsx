import { useState, type ComponentProps } from 'react';

import { TOP } from './contents';
import { TitleLayer } from './TitleLayer';
import type { PassageChange } from './usePassageChange';
import { WordsLayer } from './WordsLayer';

type Props = ComponentProps<typeof TitleLayer> & { passages: PassageChange };

/** What was lifted from the fiche, over it: its title, or one of its passages. */
export function FicheLayer({ passages, ...layer }: Props) {
  const { key } = layer.lifted;
  // The one of a fiche replaced meanwhile is on the page no more.
  const [{ target, of }, setTarget] = useState(() => ({ target: passages.targetOf(key), of: key }));
  if (key !== of) {
    setTarget({ target: passages.targetOf(key) ?? target, of: key });
  }
  if (key === TOP) {
    return <TitleLayer {...layer} />;
  }
  return target === null ? null : <WordsLayer {...layer} change={passages} target={target} />;
}
