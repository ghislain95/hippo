import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { Badge } from '@/ui/Badge';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { templateTexts } from '../texts';
import { FicheSection } from './FicheSection';
import { FicheText } from './FicheText';
import { SectionTitle } from './SectionTitle';
import { TextList } from './TextList';

type Fiche = components['schemas']['FicheTechArticle'];
type Link = components['schemas']['FicheLink'];

/** The only schemes ever opened (RG-02). */
const OPENABLE = /^https?:\/\//i;

/**
 * A technical article (E1, E2): TL;DR, versions as badges, what changes, the details with their
 * code, pitfalls and links; an empty list without its heading (RG-41).
 */
export function TechArticleTemplate({ fiche }: { fiche: Fiche }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.xl }}>
      <View
        style={[
          styles.box,
          {
            gap: theme.spacing.xs,
            padding: theme.spacing.lg,
            borderRadius: theme.radius.card,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
        <ThemedText size="caption" weight="bold" color="accent" accessibilityRole="header">
          {templateTexts.tldr}
        </ThemedText>
        <FicheText text={fiche.tldr} />
      </View>
      {fiche.versions.length === 0 ? null : (
        <View style={[styles.badges, { gap: theme.spacing.sm }]}>
          {fiche.versions.map((version, index) => (
            <View key={index} testID="fiche-version">
              <Badge label={`${version.name} ${version.version}`} color="accent" />
            </View>
          ))}
        </View>
      )}
      {fiche.key_changes.length === 0 ? null : (
        <View style={{ gap: theme.spacing.sm }}>
          <SectionTitle title={templateTexts.keyChanges} />
          <TextList items={fiche.key_changes} />
        </View>
      )}
      {fiche.details.map((section, index) => (
        <FicheSection key={index} section={section} />
      ))}
      {fiche.pitfalls.length === 0 ? null : (
        <View style={{ gap: theme.spacing.sm }}>
          <SectionTitle title={templateTexts.pitfalls} />
          <TextList items={fiche.pitfalls} />
        </View>
      )}
      {fiche.links.length === 0 ? null : (
        <View style={{ gap: theme.spacing.sm }}>
          <SectionTitle title={templateTexts.links} />
          {fiche.links.map((link, index) => (
            <FicheLink key={index} link={link} />
          ))}
        </View>
      )}
    </View>
  );
}

/** A link of the fiche: its label and its URL, opened outside the app when http or https. */
function FicheLink({ link }: { link: Link }) {
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  const openable = OPENABLE.test(link.url);
  const text = (
    <>
      <ThemedText color={openable ? 'accent' : 'text'}>{link.label}</ThemedText>
      <ThemedText size="caption" color="textMuted" selectable>
        {link.url}
      </ThemedText>
    </>
  );
  if (!openable) {
    return <View style={{ gap: theme.spacing.xxs }}>{text}</View>;
  }
  const open = () => {
    setFailed(false);
    // The error is not kept: it can hold the URL (ADR-0027).
    Linking.openURL(link.url).catch(() => setFailed(true));
  };
  return (
    <View style={{ gap: theme.spacing.xxs }}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={link.label}
        onPress={open}
        style={{ gap: theme.spacing.xxs, minHeight: theme.sizes.target }}
      >
        {text}
      </Pressable>
      {failed ? (
        <ThemedText size="caption" color="danger" accessibilityRole="alert">
          {templateTexts.linkFailed}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
