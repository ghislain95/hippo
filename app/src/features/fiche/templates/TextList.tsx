import { View } from 'react-native';

import { useTheme } from '@/ui/theme/useTheme';

import { BulletRow } from './BulletRow';
import { FicheText } from './FicheText';

type Props = {
  items: readonly string[];
};

/** A list of fiche texts, in its order, each after a bullet. */
export function TextList({ items }: Props) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      {items.map((item, index) => (
        <BulletRow key={index}>
          <FicheText text={item} />
        </BulletRow>
      ))}
    </View>
  );
}
