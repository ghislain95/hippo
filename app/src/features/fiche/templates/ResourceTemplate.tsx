import { View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { alternativeNote, isShown, templateTexts } from '../texts';
import { BulletRow } from './BulletRow';
import { Facts, type Fact } from './Facts';
import { FicheLink } from './FicheLink';
import { FicheText } from './FicheText';
import { Part } from './Part';
import { TextList } from './TextList';

type Fiche = components['schemas']['FicheResource'];

/**
 * A resource (I2): name, link and pricing, what it is, its use cases, when to use it and its
 * alternatives (name in bold, then its note); a null value or an empty list without its label
 * (RG-42).
 */
export function ResourceTemplate({ fiche }: { fiche: Fiche }) {
  const theme = useTheme();
  const facts: Fact[] = [{ label: templateTexts.name, value: fiche.name }];
  if (fiche.url !== null) {
    facts.push({
      label: templateTexts.link,
      content: <FicheLink link={{ label: fiche.url, url: fiche.url }} />,
    });
  }
  if (fiche.pricing !== null) {
    facts.push({ label: templateTexts.pricing, value: fiche.pricing });
  }
  return (
    <View style={{ gap: theme.spacing.xl }}>
      <Facts facts={facts} layout="rows" />
      <Part title={templateTexts.whatItIs}>
        <FicheText text={fiche.what_it_is} />
      </Part>
      {fiche.use_cases.length === 0 ? null : (
        <Part title={templateTexts.useCases}>
          <TextList items={fiche.use_cases} />
        </Part>
      )}
      {fiche.when_to_use === null ? null : (
        <Part title={templateTexts.whenToUse}>
          <ThemedText selectable>{fiche.when_to_use}</ThemedText>
        </Part>
      )}
      {fiche.alternatives.length === 0 ? null : (
        <Part title={templateTexts.alternatives}>
          <View style={{ gap: theme.spacing.sm }}>
            {fiche.alternatives.map((alternative, index) => (
              <BulletRow key={index}>
                <ThemedText selectable>
                  <ThemedText weight="bold">{alternative.name}</ThemedText>
                  {isShown(alternative.note) ? alternativeNote(alternative.note) : null}
                </ThemedText>
              </BulletRow>
            ))}
          </View>
        </Part>
      )}
    </View>
  );
}
