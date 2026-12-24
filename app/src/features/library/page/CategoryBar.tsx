import { categoryFill } from '@/ui/colour';

import { ListBar, type ListBarProps } from '../ListBar';
import { HeaderStrip } from './HeaderStrip';
import { useStrip } from './useStrip';

type Props = Omit<ListBarProps, 'header' | 'past'> & {
  /** The colour of the category. */
  colour: string;
};

/**
 * The native bar of a category's page (library-tiles design D4). It has the colour of the header from the
 * start, then that of the page once the header has gone under it: wherever the page rests, the clock,
 * the title and the icons read on what is under them.
 */
export function CategoryBar({ colour, ...bar }: Props) {
  const { height, past, turned } = useStrip();
  return (
    <>
      <HeaderStrip height={height} fill={categoryFill(colour).fill} past={past} />
      <ListBar {...bar} header={colour} past={turned} />
    </>
  );
}
