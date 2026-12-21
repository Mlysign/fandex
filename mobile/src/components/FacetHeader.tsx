// The head of a tag, person or studio page: back, what kind of page it is, the
// name, the numbers, and whatever the page adds under them.
//
// Pure, so the website's build can render it on a server for the static facet
// pages (mobile/web/render.tsx) and the app's FacetScreen draws the same thing.
// Anything that needs the app (the Fandex impact, the sort menu, a biography
// that opens on a tap) comes in as a slot.

import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StatStrip } from '~/components/kit';
import { ROLE_LABEL } from '~/lib/creditLine';
import { color, radius, type } from '~/theme';
import { t, textRecord } from '~/lib/i18n';

export type FacetKind = 'tag' | 'person' | 'studio' | 'franchise';

export const KIND_LABEL = textRecord<FacetKind>(() => ({ tag: t('Tag'), person: t('Person'), studio: t('Studio'), franchise: t('Franchise') }));
export { ROLE_LABEL };

/** The line over the name: "Tag", "Franchise", or a person's or a studio's roles, most frequent first. */
export function facetEyebrow(kind: FacetKind, roles: string[]): string {
  if (kind === 'tag' || kind === 'franchise') return KIND_LABEL[kind];
  return roles.length ? roles.map((r) => ROLE_LABEL[r] ?? r).join(' · ') : KIND_LABEL[kind];
}

export function FacetHeader({ back, aside, eyebrow, name, avatar, life, bio, tiles, extra, count, sort, status }: {
  back: ReactNode;
  /** Level with the back button, at the right: how much of it you have been through and what you gave it (the app, signed in). */
  aside?: ReactNode;
  eyebrow: string;
  name: string;
  avatar?: ReactNode;
  /** Under the name: a person's dates, a tag's other spellings. */
  life?: string;
  bio?: ReactNode;
  /** The strip of numbers. Left out where `aside` and `extra` say the same (the app, signed in, since 2026-11-29). */
  tiles?: { label: string; value: string }[];
  /** Under the numbers: the recommendation seal in the app. */
  extra?: ReactNode;
  /** The "titles · N" line. */
  count: string;
  sort?: ReactNode;
  /** Under the count: whether more titles are still on their way, or which providers failed (the app only). */
  status?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      {aside ? <View style={styles.top}>{back}{aside}</View> : back}
      {/* Space under it, or the photo's top touches the role line (Nils, Miro board, 2026-11-05). */}
      <Text style={[type.eyebrow, { color: color.accent, marginBottom: 12 }]}>{eyebrow}</Text>
      <View style={styles.who}>
        {avatar}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" style={[type.serifXl, { marginTop: 6 }]}>{name}</Text>
          {life ? <Text style={[type.meta, { marginTop: 4 }]}>{life}</Text> : null}
        </View>
      </View>
      {bio}
      {tiles?.length ? <View style={{ marginTop: 16 }}><StatStrip cells={tiles} /></View> : null}
      {extra}
      <View style={styles.sortRow}>
        <Text style={[type.micro, { color: color.accent, letterSpacing: 0.8 }]}>{count}</Text>
        {sort}
      </View>
      {status}
    </View>
  );
}

/** The round back button's look, for the app's Pressable and the static page's link. */
export const backButtonStyle = {
  width: 36, height: 36, marginBottom: 16, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center',
  backgroundColor: color.surfaceElevated, borderWidth: 1, borderColor: color.border,
} as const;

const styles = StyleSheet.create({
  header: { paddingBottom: 16 },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  sortRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 20, minHeight: 30 },
});
