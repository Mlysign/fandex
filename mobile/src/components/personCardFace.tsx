// What a person card looks like, with nothing that needs the app running: no
// router, no state. PersonCard.tsx wraps it for the app; the website's static
// home page (web/render.tsx) uses StaticPersonCard. Kept apart from
// PersonCard.tsx so the server bundle never imports expo-router, as
// cardFace.tsx is kept apart from cards.tsx.

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Img } from '~/components/Img';
import { color, font, radius, type } from '~/theme';
import { t, tn } from '~/lib/i18n';

export interface PopularPerson {
  key: string;
  name: string;
  href: string;
  portraitUrl: string | null;
  titleCount: number;
  topRole: string;
  /** The medium most of their titles are. Absent in a people file written before 2026-10-18. */
  topType?: string;
}

/** The site's roleLabel (src/lib/personRail.ts). A book's creator is its author, a board game's its designer. */
export function roleLabel(role: string, topType?: string): string {
  switch (role) {
    case 'director': return t('Director');
    case 'writer': return t('Writer');
    case 'creator': return topType === 'book' ? t('Author') : topType === 'boardgame' ? t('Designer') : t('Creator');
    case 'cast': return t('Actor');
    default: return role.charAt(0).toUpperCase() + role.slice(1);
  }
}

/** "Guillermo del Toro" → "GT". */
function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return ((parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '')).toUpperCase();
}

/** The portrait, or the initials where there is none (or it failed to load). */
export function PersonFace({ person, failed, onError }: { person: PopularPerson; failed?: boolean; onError?: () => void }) {
  return person.portraitUrl && !failed
    ? <Img uri={person.portraitUrl} width={110} alt="" style={personStyles.fill} onError={onError} />
    : <Text style={[type.serifMd, { color: color.textSecondary }]}>{initials(person.name)}</Text>;
}

/** The name on two lines and "Director · 12 titles" under it. */
export function PersonCaption({ person, hovered }: { person: PopularPerson; hovered?: boolean }): ReactNode {
  return (
    <>
      <Text numberOfLines={2} style={[personStyles.name, hovered && { textDecorationLine: 'underline' }]}>{person.name}</Text>
      <Text style={[type.label, { color: color.textSecondary, marginTop: 2 }]}>
        {roleLabel(person.topRole, person.topType)} · {tn('{n} title', '{n} titles', person.titleCount)}
      </Text>
    </>
  );
}

export const personLabel = (person: PopularPerson) => `${person.name}, ${roleLabel(person.topRole, person.topType)}`;

/** The card as a plain link, for a static page. */
export function StaticPersonCard({ person }: { person: PopularPerson }) {
  return (
    <Pressable {...({ href: person.href } as object)} accessibilityRole="link" accessibilityLabel={personLabel(person)} style={personStyles.card}>
      <View style={personStyles.circle}><PersonFace person={person} /></View>
      <PersonCaption person={person} />
    </Pressable>
  );
}

export const personStyles = StyleSheet.create({
  card: { width: 110 },
  circle: {
    width: 110, height: 110, borderRadius: radius.full, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
    backgroundColor: color.surfaceElevated, borderWidth: 1, borderColor: color.border,
  },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  name: { marginTop: 8, paddingHorizontal: 2, fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: color.textPrimary },
});
