// The four legal pages, as one row of links. They are static pages on the
// website (mobile/web/build.mjs writes them from the site's legal content), so
// in a browser these are plain anchors and on a device they open the address.
//
// German law wants the Impressum two clicks from anywhere, which is why this
// row is on every public page and on the You tab, and not only behind a menu.

import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { t } from '~/lib/i18n';
import { currentLanguage } from '~/lib/i18n/core';
import { launchLinks } from '~/lib/launch';
import { color, font, space } from '~/theme';

export const SITE_URL = 'https://fandex.org';

// The old site's four, in its order and under its labels (src/components/legal/LegalLinks.tsx).
// The site has each page in English and German: German for a German app, English otherwise.
const DOCS = (): [string, string][] => [
  ['privacy', t('Privacy')],
  ['terms', t('Terms')],
  ['support', t('Contact')],
  ['imprint', t('Imprint')],
];

export function LegalLinks() {
  const web = Platform.OS === 'web';
  // The launch pages (/app, /press, …) join the row only once LAUNCHED is true (lib/launch.ts).
  const links: [string, string][] = [
    ...launchLinks().map((p): [string, string] => [p.path, p.label]),
    ...DOCS().map(([doc, label]): [string, string] => [`/legal/${currentLanguage().code === 'de' ? 'de' : 'en'}/${doc}`, label]),
  ];
  return (
    <View style={styles.row} accessibilityRole={web ? ('navigation' as never) : undefined} accessibilityLabel={t('Legal')}>
      {links.map(([path, label]) => {
        // react-native-web renders a Text with an `href` as an <a>. React Native
        // itself has no such prop, hence the cast.
        const link = web ? ({ href: path } as object) : { onPress: () => void Linking.openURL(`${SITE_URL}${path}`) };
        return (
          <Text key={path} {...link} accessibilityRole="link" style={styles.link}>
            {label}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: space.sm },
  // 44 tall, so each word is a tap target and not only a word.
  link: { fontFamily: font.mono, fontSize: 11, lineHeight: 44, letterSpacing: 0.5, color: color.textSecondary },
});
