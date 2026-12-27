import { useState } from 'react';
import { Linking, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { Button } from '@/ui/Button';
import { Inked } from '@/ui/motion/Inked';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { templateTexts } from '../texts';
import { Facts, type Fact } from './Facts';
import { FicheLink } from './FicheLink';
import { Lead } from './Lead';
import { mapsUrl } from './mapsUrl';
import { Part } from './Part';
import { TextList } from './TextList';

type Fiche = components['schemas']['FichePlace'];

/**
 * A place (I1): what to do, its name, kind, city and address, « Ouvrir dans Plans » on its search,
 * practical information, the best time and the website; a null value or an empty list without its
 * label (RG-42).
 */
export function PlaceTemplate({ fiche }: { fiche: Fiche }) {
  const theme = useTheme();
  const facts: Fact[] = [
    { label: templateTexts.place, value: fiche.name },
    { label: templateTexts.placeKind, value: fiche.place_kind },
  ];
  if (fiche.city !== null) {
    facts.push({ label: templateTexts.city, value: fiche.city });
  }
  if (fiche.address !== null) {
    facts.push({ label: templateTexts.address, value: fiche.address, selectable: true });
  }
  return (
    <>
      <Lead title={templateTexts.whatToDo} text={fiche.what_to_do} />
      <View style={{ gap: theme.spacing.sm }}>
        <Facts facts={facts} layout="rows" />
        <OpenInMaps query={fiche.maps_query} />
      </View>
      {fiche.practical_info.length === 0 ? null : (
        <Part id="practical_info" title={templateTexts.practicalInfo}>
          <TextList items={fiche.practical_info} />
        </Part>
      )}
      {fiche.best_time === null ? null : (
        <Part id="best_time" title={templateTexts.bestTime}>
          <Inked>
            <ThemedText selectable>{fiche.best_time}</ThemedText>
          </Inked>
        </Part>
      )}
      {fiche.website === null ? null : (
        <Part id="website" title={templateTexts.website}>
          <Inked>
            <FicheLink link={fiche.website} />
          </Inked>
        </Part>
      )}
    </>
  );
}

/** « Ouvrir dans Plans » (design D6): Apple Plans on the place's search, a failure said below. */
function OpenInMaps({ query }: { query: string }) {
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  const open = () => {
    setFailed(false);
    // The error is not kept: it can hold the URL, and so the place (ADR-0027).
    Linking.openURL(mapsUrl(query)).catch(() => setFailed(true));
  };
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <Button label={templateTexts.openInMaps} onPress={open} />
      {failed ? (
        <ThemedText
          size="caption"
          color="danger"
          accessibilityRole="alert"
          style={{ textAlign: 'center' }}
        >
          {templateTexts.linkFailed}
        </ThemedText>
      ) : null}
    </View>
  );
}
