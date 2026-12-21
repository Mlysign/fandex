// Where Trakt sends the person back to after the phone's browser sign-in
// (https://fandex.org/auth/trakt, lib/trakt.ts). The sign-in itself is finished
// by AuthProvider, which is handed the same address.
//
// In the app (a Play install opens this address itself, and the hand-on below
// arrives as fandex://auth/trakt) the router sees the address too, and without
// a screen here it would show "not found" over the app while the sign-in
// completes underneath: this goes to You.
//
// On the site it is a phone's sign-in coming back through the browser.
// lib/trakt.ts has already handed it on to the app before anything rendered;
// this page keeps a button in case the browser wants a tap first. The web build
// signs in to Trakt with a code, never through here.

import { Redirect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '~/components/kit';
import { usePageTitle } from '~/lib/pageTitle';
import { TRAKT_SITE_HANDS_ON } from '~/lib/trakt';
import { color, space, type } from '~/theme';
import { t } from '~/lib/i18n';

export default function TraktReturn() {
  usePageTitle(t('Signing in'));
  if (!TRAKT_SITE_HANDS_ON) return <Redirect href="/profile" />;
  return (
    <View style={styles.screen}>
      <View style={styles.box}>
        <Text style={type.serifMd}>{t('Back to the Fandex app')}</Text>
        <Text style={type.bodySm}>{t('Your Trakt sign-in continues in the app. If it did not open, tap the button.')}</Text>
        <Button label={t('Open the app')} variant="primary" size="md" pill onPress={() => { window.location.href = TRAKT_SITE_HANDS_ON as string; }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg, backgroundColor: color.surface },
  box: { maxWidth: 420, gap: space.md, alignItems: 'flex-start' },
});
