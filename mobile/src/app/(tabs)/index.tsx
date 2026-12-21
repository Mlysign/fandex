// Home. The site's landing page (src/app/HomePageClient.tsx): the type filter,
// then rails. Signed in: Up next, Recommended for you, Popular right now,
// Upcoming, Popular people. Signed out: a panel that says what signing in
// unlocks, and the public rails.
//
// Where the rails come from is lib/homeFeed.ts and lib/popularPeople.ts.

import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Reanimated, { Easing as REasing, FadeIn, FadeOut, LayoutAnimationConfig, LinearTransition } from 'react-native-reanimated';
import { CardRail, Rail } from '~/components/cards';
import { CARD_TITLE } from '~/components/cardFace';
import { PersonCard } from '~/components/PersonCard';
import { Button, EmptyState, Eyebrow, Panel, Skeleton } from '~/components/kit';
import { SubBar } from '~/components/SubBar';
import { Screen } from '~/components/ui';
import { UpNextRail } from '~/components/UpNext';
import { usePageTitle } from '~/lib/pageTitle';
import { useAuth } from '~/lib/AuthProvider';
import type { CardItem } from '~/lib/cards';
import { FEEL } from '~/lib/feel';
import { offersApp, PLAY_STORE_URL } from '~/lib/launch';
import { useHomeRails } from '~/lib/useHomeRails';
import { usePopularPeople } from '~/lib/popularPeople';
import { useTypeFilter } from '~/lib/typeFilter';
import { breakpoint, color, radius, type } from '~/theme';
import { t } from '~/lib/i18n';

const EMPHASIZED = REasing.bezier(0.2, 0, 0, 1);
const SECTION_MOVE = LinearTransition.duration(FEEL.layoutMs + 60).easing(EMPHASIZED);
const SECTION_IN = FadeIn.duration(FEEL.layoutMs).easing(EMPHASIZED);
const SECTION_OUT = FadeOut.duration(150);

/**
 * One of Home's sections. When one above it goes (Up next with Shows filtered
 * out) or comes back, or grows or shrinks, this one slides to close the gap
 * instead of jumping; one that goes fades out, one that comes fades in.
 */
function Section({ children }: { children: ReactNode }) {
  return <Reanimated.View layout={SECTION_MOVE} entering={SECTION_IN} exiting={SECTION_OUT}>{children}</Reanimated.View>;
}

/** A rail's worth of placeholders, the size of the cards that replace them. */
function RailSkeleton({ title }: { title: string }) {
  return (
    <Rail title={title}>
      {Array.from({ length: 6 }, (_, i) => (
        <View key={i} style={styles.skeletonCard}>
          <Skeleton style={{ width: '100%', aspectRatio: 2 / 3 }} />
          {/* The title line is 24 px of it, gone with the title (CARD_TITLE). */}
          <View style={{ padding: 10, gap: 7, height: CARD_TITLE ? 98 : 74 }}>
            {CARD_TITLE ? <Skeleton style={{ height: 12, width: '80%', borderRadius: radius.xs }} /> : null}
            <Skeleton style={{ height: 12, width: '40%', borderRadius: radius.xs }} />
            <Skeleton style={{ height: 28, marginTop: 'auto', borderRadius: radius.md }} />
          </View>
        </View>
      ))}
    </Rail>
  );
}

export default function HomeScreen() {
  usePageTitle(null);
  const router = useRouter();
  const auth = useAuth();
  const types = useTypeFilter();
  const { width } = useWindowDimensions();
  const roomy = width >= breakpoint.md;
  const { feed, failed, load, recommendation, upcoming, trending, withoutHidden, signedIn, personalPending } = useHomeRails();
  const { people, noneForTypes } = usePopularPeople(types.shown);

  const rail = (title: string, items: CardItem[] | null | undefined, seeAllHref: string, forYou = false) => {
    if (!items?.length) return null;
    const shown = withoutHidden(items).filter((i) => types.isVisible(i.type));
    if (shown.length) return <Section key={title}><CardRail title={title} items={shown} seeAllHref={seeAllHref} forYou={forYou} recommended={forYou} /></Section>;
    // The rail has titles, and none of a type you are looking at. Say so; an absent rail reads as broken.
    return (
      <Section key={`${title}:none`}>
      <Rail title={title} forYou={forYou} seeAllHref={seeAllHref}>
        <Text style={[type.bodySm, { paddingVertical: 24 }]}>
          {t('Nothing here matches the types you track.')}{' '}
          <Text accessibilityRole="link" onPress={() => router.push('/settings')} style={{ color: color.accent, textDecorationLine: 'underline' }}>
            {t('Change that')}
          </Text>
          .
        </Text>
      </Rail>
      </Section>
    );
  };

  const hasRails = !!(feed?.trending.length || feed?.candidates.length || recommendation?.length);

  return (
    <Screen wide>
      <SubBar searchButton />
      <ScrollView contentContainerStyle={[styles.main, roomy && { paddingVertical: 32, gap: 32 }]}>
        {/* The page as it first draws just appears; only a section that comes or goes later fades. */}
        <LayoutAnimationConfig skipEntering>
        {auth.status === 'signedOut' ? (
          <Panel style={styles.guest}>
            <Eyebrow>{t('Guest mode')}</Eyebrow>
            <Text style={[type.serifLg, { marginTop: 6, marginBottom: 12 }]}>{t('Sign in to unlock your Fandex Score')}</Text>
            <View style={styles.guestActions}>
              {/* "Sign in", not "with Trakt": the card it opens offers Trakt, Google and Discord (2026-10-23). */}
              <Button label={t('Sign in')} variant="primary" pill onPress={() => router.push('/profile')} />
              <Text accessibilityRole="link" onPress={() => router.push('/discover')} style={[type.label, { color: color.textSecondary }]}>
                {t('Browse without an account →')}
              </Text>
            </View>
          </Panel>
        ) : null}
        {/* Its own card under the sign-in card, for an Android phone's browser, once there is a Play listing (lib/launch.ts). */}
        {auth.status === 'signedOut' && offersApp(Platform.OS, typeof navigator === 'undefined' ? undefined : navigator.userAgent) ? (
          <Panel style={styles.guest}>
            <Eyebrow>{t('Fandex for Android')}</Eyebrow>
            <Text style={[type.body, { marginTop: 6, marginBottom: 12 }]}>{t('Reminders on release day, and it works offline.')}</Text>
            <View style={styles.guestActions}>
              <Button label={t('Get it on Google Play')} variant="primary" pill href={PLAY_STORE_URL} />
            </View>
          </Panel>
        ) : null}

        {signedIn && types.isVisible('show') ? <Section key="upnext"><UpNextRail /></Section> : null}

        {failed && !feed ? (
          <EmptyState
            title={t('Couldn\'t load today\'s page')}
            hint={t('The release feed did not answer. What is on this device still works.')}
            actions={<Button label={t('Try again')} variant="secondary" size="md" onPress={load} />}
          />
        ) : !feed ? (
          <>
            {signedIn ? <RailSkeleton title={t('Recommended for you')} /> : null}
            <RailSkeleton title={t('Popular right now')} />
          </>
        ) : !hasRails && !personalPending ? (
          <EmptyState title={t('Nothing to show right now')} hint={t('The providers didn\'t return any releases for today\'s page.')} />
        ) : (
          <>
            {personalPending ? <RailSkeleton title={t('Recommended for you')} /> : rail(t('Recommended for you'), recommendation, '/recommendations', true)}
            {rail(t('Popular right now'), trending ?? feed.trending, '/discover')}
            {rail(t('Upcoming'), upcoming?.length ? upcoming : feed.upcoming, '/calendar')}
            {/* Follows the type filter since 2026-12-13 (Nils): only Games showing is game
                directors and writers, only Books is authors (lib/popularPeople.ts). The old
                site left it unfiltered. */}
            {people.length ? (
              <Section key="people">
                <Rail title={t('Popular people')} seeAllHref="/discover">
                  {people.map((person) => <PersonCard key={person.key} person={person} />)}
                </Rail>
              </Section>
            ) : noneForTypes ? (
              <Section key="people:none">
                <Rail title={t('Popular people')} seeAllHref="/discover">
                  <Text style={[type.bodySm, { paddingVertical: 24 }]}>{t('Nobody is credited for the types you are showing.')}</Text>
                </Rail>
              </Section>
            ) : null}
          </>
        )}
        </LayoutAnimationConfig>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  main: { width: '100%', maxWidth: 1024, alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 16, gap: 24 },
  guest: { paddingHorizontal: 16, paddingVertical: 16 },
  guestActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  skeletonCard: {
    width: 150, overflow: 'hidden', borderRadius: radius.md, borderWidth: 1, borderColor: color.border, backgroundColor: color.surfaceElevated,
  },
});
