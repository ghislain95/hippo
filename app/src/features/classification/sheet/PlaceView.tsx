import { Stack } from 'expo-router';

import { HeaderButton } from '@/ui/HeaderButton';

import { filingTexts } from '../filingTexts';
import { PlacePicker } from '../PlacePicker';
import type { Creation } from './useCreation';

type Props = { creation: Creation };

/** « Ailleurs… »: every place a new category can take, in the place of « Ranger », which keeps its draft. */
export function PlaceView({ creation }: Props) {
  const { name, where, backFromElsewhere, pickElsewhere } = creation;
  return (
    <>
      <Stack.Screen
        options={{
          title: filingTexts.placeTitle,
          headerLeft: () => (
            <HeaderButton label={filingTexts.title} back onPress={backFromElsewhere} />
          ),
          headerRight: () => null,
        }}
      />
      <PlacePicker
        name={name}
        places={where.free.rows}
        follows={false}
        parentId={where.chosen}
        root={where.free.root ? filingTexts.firstLevel : null}
        onChoose={pickElsewhere}
      />
    </>
  );
}
