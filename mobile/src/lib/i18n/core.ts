// The app's language (Nils, 2026-12-20): every text on screen in the language
// the person picks in Settings, apart from the country, which keeps where to
// watch and release dates. Titles follow the language too.
//
// The English text IS the key: a screen writes `t('Region updated.')`, and
// English needs no file of its own. Every other language is one file in this
// folder mapping the English text to its own (`de.ts`), so a new language is
// one more file and one line in `DICTIONARIES` (index.tsx). A text no file has
// yet stays English. `i18n.test.ts` reads every `t(…)` and `tn(…)` in the app
// and fails on a text a full language lacks, or on placeholders that differ.
//
// Pure: no React, no storage, so tests and the website's server render read it.

/** A language's own texts, keyed by the English text. A plural is one entry, keyed by the English OTHER form. */
export type Dictionary = Readonly<Record<string, string | PluralForms>>;
/** A plural's forms, as `Intl.PluralRules` names them. `other` is always there. */
export type PluralForms = Readonly<Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }>;
export type Vars = Readonly<Record<string, string | number | null | undefined>>;

export interface AppLanguage {
  /** The setting's value ("de", "zh-Hans"). */
  code: string;
  /** Its name in itself ("Deutsch"), as a language list shows it. */
  name: string;
  /** The BCP 47 tag numbers and dates are written for ("de-DE" is not needed: "de" will do). */
  locale: string;
  /** The key a title's name in this language is stored under (`src/lib/titles.ts`), or null for none stored. */
  titleKey: string | null;
  /** Whether the app's texts are translated, or only titles follow it (texts stay English). */
  full: boolean;
}

/**
 * Every language the setting offers. The first eight are translated in full at
 * launch (Nils, 2026-12-20). The rest are the title languages Fandex already
 * stores (`TITLE_LANGUAGES`): picking one shows titles in it, texts in English,
 * so nobody loses the titles they see today.
 */
export const APP_LANGUAGES: readonly AppLanguage[] = [
  { code: 'en', name: 'English', locale: 'en', titleKey: 'en', full: true },
  { code: 'de', name: 'Deutsch', locale: 'de', titleKey: 'de', full: true },
  { code: 'es', name: 'Español', locale: 'es', titleKey: 'es', full: true },
  { code: 'fr', name: 'Français', locale: 'fr', titleKey: 'fr', full: true },
  { code: 'pt', name: 'Português', locale: 'pt', titleKey: 'pt', full: true },
  { code: 'it', name: 'Italiano', locale: 'it', titleKey: 'it', full: true },
  { code: 'zh-Hans', name: '简体中文', locale: 'zh-Hans', titleKey: null, full: true },
  { code: 'ja', name: '日本語', locale: 'ja', titleKey: 'ja', full: true },
  { code: 'nl', name: 'Nederlands', locale: 'nl', titleKey: 'nl', full: false },
  { code: 'sv', name: 'Svenska', locale: 'sv', titleKey: 'sv', full: false },
  { code: 'no', name: 'Norsk', locale: 'nb', titleKey: 'no', full: false },
  { code: 'da', name: 'Dansk', locale: 'da', titleKey: 'da', full: false },
  { code: 'fi', name: 'Suomi', locale: 'fi', titleKey: 'fi', full: false },
  { code: 'pl', name: 'Polski', locale: 'pl', titleKey: 'pl', full: false },
  { code: 'cs', name: 'Čeština', locale: 'cs', titleKey: 'cs', full: false },
  { code: 'el', name: 'Ελληνικά', locale: 'el', titleKey: 'el', full: false },
  { code: 'ko', name: '한국어', locale: 'ko', titleKey: 'ko', full: false },
  { code: 'hi', name: 'हिन्दी', locale: 'hi', titleKey: 'hi', full: false },
  { code: 'af', name: 'Afrikaans', locale: 'af', titleKey: 'af', full: false },
];

export const DEFAULT_LANGUAGE = 'en';

export const languageOf = (code: string | null | undefined): AppLanguage | null =>
  APP_LANGUAGES.find((l) => l.code === code) ?? null;

/**
 * The language a first start picks from the phone's languages, best first
 * ("de-DE", "zh-Hans-CN", "nb-NO"), or English. Chinese counts as Simplified
 * unless it says Traditional or a region that writes it (Taiwan, Hong Kong, Macao).
 */
export function pickLanguage(tags: readonly (string | null | undefined)[]): string {
  for (const raw of tags) {
    if (!raw) continue;
    const parts = raw.replace(/_/g, '-').split('-');
    const base = parts[0].toLowerCase();
    if (base === 'zh') {
      const rest = parts.slice(1).map((p) => p.toLowerCase());
      if (rest.includes('hant') || rest.some((p) => p === 'tw' || p === 'hk' || p === 'mo')) continue;
      return 'zh-Hans';
    }
    const code = base === 'nb' || base === 'nn' ? 'no' : base;
    if (languageOf(code)) return code;
  }
  return DEFAULT_LANGUAGE;
}

/** The languages a title is shown in for an app language, best first: its own, then English. */
export function titleLanguagesForApp(code: string | null | undefined): string[] {
  const key = languageOf(code)?.titleKey;
  return key && key !== 'en' ? [key, 'en'] : ['en'];
}

// ── The current language ────────────────────────────────────────────────────

let current: AppLanguage = languageOf(DEFAULT_LANGUAGE)!;
let dict: Dictionary = {};
let plurals: Intl.PluralRules | null = null;

/** Make `code` the language every `t` answers in, with its texts. Called by the provider, and by tests. */
export function applyLanguage(code: string, texts: Dictionary | undefined): void {
  current = languageOf(code) ?? languageOf(DEFAULT_LANGUAGE)!;
  dict = texts ?? {};
  try {
    plurals = new Intl.PluralRules(current.locale);
  } catch {
    plurals = null;
  }
}

export const currentLanguage = (): AppLanguage => current;
export const currentLocale = (): string => current.locale;

function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    if (!(name in vars)) return whole;
    const v = vars[name];
    // A count is written the language's way ("1.234"); a year never is.
    return v == null ? '' : typeof v === 'number' && !/year/i.test(name) ? num(v) : String(v);
  });
}

/** A number written the language's way ("1.234" in German). */
export function num(n: number): string {
  try {
    return n.toLocaleString(current.locale);
  } catch {
    return n.toLocaleString('en');
  }
}

/**
 * A text in the current language. `{name}` in it is filled from `vars`, a
 * number written the language's way. The English text is the key, so write it
 * out in full at the call: the test finds texts by reading the calls.
 */
export function t(english: string, vars?: Vars): string {
  const own = dict[english];
  return fill(typeof own === 'string' ? own : english, vars);
}

/**
 * A text that depends on a count: `tn('{n} title', '{n} titles', n)`. `{n}`
 * is the count, written the language's way. A language's file holds the forms
 * its grammar needs, keyed by the English plural.
 */
export function tn(one: string, other: string, n: number, vars?: Vars): string {
  const all = { n, ...vars };
  const own = dict[other];
  if (own && typeof own === 'object') {
    let rule: Intl.LDMLPluralRule = n === 1 ? 'one' : 'other';
    try { if (plurals) rule = plurals.select(n); } catch { /* the simple rule above */ }
    return fill(own[rule] ?? own.other, all);
  }
  if (typeof own === 'string') return fill(own, all);
  return fill(n === 1 ? one : other, all);
}

/**
 * A record whose values are texts, read in the current language at each access:
 * `TYPE_LABEL[kind]` stays a plain lookup at every call site. `make` writes each
 * text as a `t('…')` call, so the test finds them.
 */
export function textRecord<K extends string | number>(make: () => Record<K, string>): Record<K, string> {
  const read = () => make() as Record<string, string>;
  return new Proxy({} as Record<K, string>, {
    get: (_, key) => (typeof key === 'string' ? read()[key] : undefined),
    has: (_, key) => typeof key === 'string' && key in read(),
    ownKeys: () => Object.keys(read()),
    getOwnPropertyDescriptor: (_, key) =>
      typeof key === 'string' && key in read() ? { enumerable: true, configurable: true, value: read()[key] } : undefined,
  });
}
