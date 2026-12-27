import type { components } from '@/api/schema.gen';
import { Inked, InkedColumn } from '@/ui/motion/Inked';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { alternativeNote, isShown, templateTexts } from '../texts';
import { BulletRow } from './BulletRow';
import { Facts, type Fact } from './Facts';
import { FicheLink } from './FicheLink';
import { Lead } from './Lead';
import { Part } from './Part';
import { TextList } from './TextList';

type Fiche = components['schemas']['FicheResource'];

/**
 * A resource (I2): what it is, its name, link and pricing, its use cases, when to use it and its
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
    <>
      <Lead title={templateTexts.whatItIs} text={fiche.what_it_is} />
      <Facts facts={facts} layout="rows" />
      {fiche.use_cases.length === 0 ? null : (
        <Part id="use_cases" title={templateTexts.useCases}>
          <TextList items={fiche.use_cases} />
        </Part>
      )}
      {fiche.when_to_use === null ? null : (
        <Part id="when_to_use" title={templateTexts.whenToUse}>
          <Inked>
            <ThemedText selectable>{fiche.when_to_use}</ThemedText>
          </Inked>
        </Part>
      )}
      {fiche.alternatives.length === 0 ? null : (
        <Part id="alternatives" title={templateTexts.alternatives}>
          <InkedColumn style={{ gap: theme.spacing.sm }}>
            {fiche.alternatives.map((alternative, index) => (
              <Inked key={index}>
                <BulletRow>
                  <ThemedText selectable>
                    <ThemedText weight="bold">{alternative.name}</ThemedText>
                    {isShown(alternative.note) ? alternativeNote(alternative.note) : null}
                  </ThemedText>
                </BulletRow>
              </Inked>
            ))}
          </InkedColumn>
        </Part>
      )}
    </>
  );
}
