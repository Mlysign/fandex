// What the About part of Settings says, and the feedback mail.
//
// The provider notices are the wording Nils approved on 2026-11-29
// (docs/release-plan/drafts/legal-texts.md, section 5, with each provider's
// source). TMDB's sentence is the one its terms give word for word; changing it
// is changing a licence condition. TMDB's terms also ask for its logo, which
// Settings draws above the notices (components/TmdbMark.tsx).

import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { CONTACT_EMAIL } from '~/lib/launch';

/** The version in app.json, "0.3.73". Empty where the build does not say. */
export const APP_VERSION: string = Constants.expoConfig?.version ?? '';

export const PROVIDER_NOTICES: readonly string[] = [
  'This product uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.',
  'Streaming availability data by JustWatch.',
  'Fandex uses Trakt but is not endorsed or certified by Trakt.',
  'Game data from IGDB.com.',
  'Steam and the Steam logo are trademarks and/or registered trademarks of Valve Corporation in the U.S. and/or other countries. Fandex is not affiliated with Valve.',
  'Book data from Open Library and Hardcover.',
  'Some game credits from Wikidata.',
];

/** Where the mail says it came from: "app 0.3.73" on a phone, "website" in a browser. */
export function feedbackOrigin(os: string = Platform.OS, version: string = APP_VERSION): string {
  if (os === 'web') return 'website';
  return version ? `app ${version}` : 'app';
}

/** A mail to the contact address with where it came from in the subject. The phone's own mail app writes it. */
export function feedbackMailto(os: string = Platform.OS, version: string = APP_VERSION): string {
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Fandex feedback (${feedbackOrigin(os, version)})`)}`;
}
