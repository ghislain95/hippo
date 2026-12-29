import { View } from 'react-native';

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
import { PassageEntry } from './PassageEntry';
import { PassageText } from './PassageText';
import { useRows } from './rows';
import { ListPart, ProsePart } from './TextPart';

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
      <Lead title={templateTexts.whatItIs} at="what_it_is" text={fiche.what_it_is} />
      <Facts facts={facts} layout="rows" />
      <ListPart at="use_cases" title={templateTexts.useCases} items={fiche.use_cases} />
      <ProsePart at="when_to_use" title={templateTexts.whenToUse} text={fiche.when_to_use} plain />
      {fiche.alternatives.length === 0 ? null : (
        <Part id="alternatives" title={templateTexts.alternatives}>
          <InkedColumn style={{ gap: theme.spacing.sm }}>
            {fiche.alternatives.map((alternative, index) => (
              <Inked key={index}>
                <Alternative at={`alternatives/${index}/note`} {...alternative} />
              </Inked>
            ))}
          </InkedColumn>
        </Part>
      )}
    </>
  );
}

type AlternativeProps = Fiche['alternatives'][number] & { at: string };

/** Its note alone is a passage: removed, the name stays, above the line that puts it back. */
function Alternative({ at, name, note }: AlternativeProps) {
  const { spacing } = useTheme();
  const rows = useRows(at, NO_NOTE);
  const draw = (said: Fiche['alternatives'][number]['note']) => (
    <ThemedText selectable>
      <ThemedText weight="bold">{name}</ThemedText>
      {isShown(said) ? alternativeNote(said) : null}
    </ThemedText>
  );
  const [row, ...added] = rows;
  const first = () => {
    if (row === undefined || row.entry === null || !isShown(row.text)) {
      return (
        <View>
          <BulletRow>{draw(row === undefined ? note : null)}</BulletRow>
          {row === undefined ? null : <PassageEntry row={row}>{null}</PassageEntry>}
        </View>
      );
    }
    return (
      <PassageEntry row={row}>
        <BulletRow>
          <PassageText row={row} drawn={{ about: name, draw }} />
        </BulletRow>
      </PassageEntry>
    );
  };
  return added.length === 0 ? (
    first()
  ) : (
    <View style={{ gap: spacing.sm }}>
      {first()}
      {added.map((each) => (
        <PassageEntry key={each.key} row={each}>
          <BulletRow bare>
            <PassageText row={each} />
          </BulletRow>
        </PassageEntry>
      ))}
    </View>
  );
}

const NO_NOTE: readonly string[] = [];
