// The store reviewer's sign-in (worker/src/reviewLogin.ts): a username and a
// password for one demo account, because every real way in may ask for a code or
// a phone. Nothing in the app links here. The Play Console instructions send the
// reviewer to fandex.org/auth/review, whose button opens this same page in the
// app (fandex://auth/review). English only: Google reads it, no user does.

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '~/components/kit';
import { ApiError } from '~/lib/api';
import { useAuth } from '~/lib/AuthProvider';
import { usePageTitle } from '~/lib/pageTitle';
import { color, font, radius, space, type } from '~/theme';

/** A browser on an Android phone, where the app may be installed. */
const ON_ANDROID_WEB = Platform.OS === 'web' && typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

function problem(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'identity-rejected') return 'Wrong username or password.';
    if (e.code === 'rate-limited') return 'Too many attempts. Wait a minute and try again.';
    if (e.code === 'offline') return 'No connection. Try again when you are online.';
    if (e.status === 404 || e.status === 405) return 'Reviewer access is switched off right now.';
  }
  return 'The sign-in did not finish. Try again.';
}

export default function ReviewSignIn() {
  usePageTitle('Reviewer sign-in');
  const auth = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = !!username.trim() && !!password.trim() && !busy;
  const submit = () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    auth.reviewSignIn(username, password).then(
      () => router.replace('/'),
      (e: unknown) => { setBusy(false); setError(problem(e)); },
    );
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.box}>
        <Text accessibilityRole="header" style={type.serifMd}>Reviewer sign-in</Text>
        {auth.status === 'loading' ? (
          <ActivityIndicator size="small" color={color.accent} />
        ) : auth.status === 'signedIn' && !busy ? (
          // Never over a signed-in account: its library on this device would be replaced by the demo one.
          <>
            <Text style={type.bodySm}>You are already signed in. To use the reviewer account, sign out on the You tab first.</Text>
            <Button label="Continue" variant="primary" size="md" pill onPress={() => router.replace('/')} />
          </>
        ) : (
          <>
            <Text style={type.bodySm}>For app store reviewers. It opens a demo account that already holds rated titles.</Text>
            {ON_ANDROID_WEB ? (
              <>
                <Button label="Open in the Fandex app" variant="primary" size="lg" onPress={() => void Linking.openURL('fandex://auth/review')} />
                <Text style={type.caption}>Install the app first. Or sign in here to use the website.</Text>
              </>
            ) : null}
            <TextInput
              value={username} onChangeText={setUsername} placeholder="Username" placeholderTextColor={color.textSecondary}
              accessibilityLabel="Username" autoCapitalize="none" autoCorrect={false} autoComplete="username" returnKeyType="next" style={styles.input}
            />
            <TextInput
              value={password} onChangeText={setPassword} placeholder="Password" placeholderTextColor={color.textSecondary}
              accessibilityLabel="Password" secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="current-password"
              returnKeyType="go" onSubmitEditing={submit} style={styles.input}
            />
            {error ? <Text accessibilityRole="alert" style={[type.caption, { color: color.danger }]}>{error}</Text> : null}
            <Button label={busy ? 'Signing in…' : 'Sign in'} variant={ON_ANDROID_WEB ? 'secondary' : 'primary'} size="lg" disabled={!ready} onPress={submit} />
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  box: { width: '100%', maxWidth: 420, gap: space.md },
  input: {
    minHeight: 48, paddingHorizontal: space.md, borderRadius: radius.md, fontFamily: font.sans, fontSize: 15,
    color: color.textPrimary, backgroundColor: color.surfaceInset, borderWidth: 1, borderColor: color.borderStrong,
  },
});
