// Where Google sends the browser back to after a sign-in (lib/google.ts). The
// address carries Google's token after the `#`. This screen takes it out of the
// address, hands it to the Worker with the secret this tab kept, and goes back
// to the page the sign-in was started on.
//
// A phone's sign-in comes back here too, in its browser sheet, and is handed on
// to the app (fandex://auth/google) before anything else runs; the app finishes
// it with the secret it kept. Opened in the app itself, this goes to You.

import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { Button } from '~/components/kit';
import { useAuth } from '~/lib/AuthProvider';
import { GOOGLE_APP_RETURN, takeGoogleReturn } from '~/lib/google';
import { signInLanding } from '~/lib/returnTo';
import { usePageTitle } from '~/lib/pageTitle';
import { color, space, type } from '~/theme';
import { t } from '~/lib/i18n';

export default function GoogleReturn() {
  usePageTitle(t('Signing in'));
  const auth = useAuth();
  const router = useRouter();
  const [failed, setFailed] = useState<{ message: string; returnTo: string } | null>(null);
  const taken = useRef(false);

  // Wait until the device knows whether it already has a session. With one, the
  // Worker adds Google to that account; sent too early, it would start a new one.
  const ready = auth.status !== 'loading';
  const { finishGoogleSignIn } = auth;
  useEffect(() => {
    if (!ready || taken.current) return;
    taken.current = true;
    if (Platform.OS !== 'web') { router.replace('/profile'); return; }
    // A phone's sign-in, being handed on to the app (lib/google.ts): not this tab's to finish.
    if (GOOGLE_APP_RETURN) return;

    const back = takeGoogleReturn();
    const returnTo = back.returnTo as Href;
    if (!back.ok) {
      // Saying no at Google is a decision, not a failure: back to where they were.
      if (back.reason === 'declined') router.replace(returnTo);
      else setFailed({ message: t('This sign-in did not come from this window, or it was already used. Start it again.'), returnTo: back.returnTo });
      return;
    }
    finishGoogleSignIn(back.idToken, back.secret).then(
      (outcome) => router.replace((signInLanding(outcome, back.returnTo) ?? returnTo) as Href),
      (e: unknown) => setFailed({ message: e instanceof Error ? e.message : t('The sign-in did not finish.'), returnTo: back.returnTo }),
    );
  }, [ready, finishGoogleSignIn, router]);

  return (
    <View style={styles.screen}>
      {GOOGLE_APP_RETURN ? (
        <View style={styles.box}>
          <Text style={type.serifMd}>{t('Back to the Fandex app')}</Text>
          <Text style={type.bodySm}>{t('Your Google sign-in continues in the app. If it did not open, tap the button.')}</Text>
          <Button label={t('Open the app')} variant="primary" size="md" pill onPress={() => { window.location.href = GOOGLE_APP_RETURN as string; }} />
        </View>
      ) : failed ? (
        <View style={styles.box}>
          <Text style={type.serifMd}>{t('Google sign-in did not finish')}</Text>
          <Text style={type.bodySm}>{failed.message}</Text>
          <Button label={t('Back')} variant="primary" size="md" pill onPress={() => router.replace(failed.returnTo as Href)} />
        </View>
      ) : (
        <View style={styles.waiting}>
          <ActivityIndicator size="small" color={color.accent} />
          <Text style={type.caption}>{t('Signing you in…')}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg, backgroundColor: color.surface },
  box: { maxWidth: 420, gap: space.md, alignItems: 'flex-start' },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
