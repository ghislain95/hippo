import type { components } from '@/api/schema.gen';
import { cleanTitle, isTitle, MAX_TITLE_LENGTH } from '@/features/offline/titleText';
import { useTitleStyle } from '@/ui/Title';

import { PassageLayer, type PassageWords } from './editing/PassageLayer';
import type { Lift, Lifted } from './editing/useLift';
import { useItemTitleSize } from './ItemTitle';
import type { Live } from './live';
import { titleTexts } from './texts';
import { hippoTitleOf } from './titleWrites';
import type { TitleWriting } from './useTitleChange';

const words: PassageWords = { clean: cleanTitle, allows: isTitle, max: MAX_TITLE_LENGTH };

type Props = {
  lift: Lift;
  lifted: Lifted;
  item: components['schemas']['Item'];
  change: TitleWriting;
  /** The height of the bar of iOS. */
  top: number;
  /** The mascot of the end of the fiche is still there. */
  mascotWaits: Live<boolean>;
};

/** The title of an item, lifted from its fiche then written (RG-163, item-title design D6, D7). */
export function TitleLayer({ item, change, lift, ...layer }: Props) {
  const style = useTitleStyle(useItemTitleSize());
  const given = hippoTitleOf(item);
  return (
    <PassageLayer
      {...layer}
      lift={lift}
      text={item.title}
      style={style}
      label={titleTexts.field}
      words={words}
      former={
        given === null
          ? null
          : { title: titleTexts.hippoWrote, text: given, onPutBack: change.putBack }
      }
      onKeep={change.keep}
    />
  );
}
