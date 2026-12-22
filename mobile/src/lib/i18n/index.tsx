// The app language as React sees it. `LanguageProvider` sits at the root, above
// everything that shows a text or a title; a screen reads `useT()` and gets
// `t`, `tn` and `num` (core.ts), and re-renders when the language changes.
//
// Rule for a component that shows text: call `useT()` in it, even when the
// text comes from a helper (a date, a count). The hook is what makes it redraw
// on a change of language: a memoised card that does not call it keeps its old words.

import { getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import {
  APP_LANGUAGES, applyLanguage, currentLanguage, languageOf, num, pickLanguage, t, tn, titleLanguagesForApp,
  type AppLanguage, type Dictionary,
} from '~/lib/i18n/core';
import { readLanguage, writeLanguage } from '~/lib/i18n/store';
import de from '~/lib/i18n/de';
import es from '~/lib/i18n/es';
import fr from '~/lib/i18n/fr';
import it from '~/lib/i18n/it';
import ja from '~/lib/i18n/ja';
import pt from '~/lib/i18n/pt';
import zhHans from '~/lib/i18n/zh-Hans';

/** Every language with texts of its own. A new one is a file beside de.ts and a line here. */
export const DICTIONARIES: Readonly<Record<string, Dictionary>> = { de, es, fr, it, ja, pt, 'zh-Hans': zhHans };

/** Whether the app's texts exist in this language (English always does). */
export const hasTexts = (code: string): boolean => code === 'en' || code in DICTIONARIES;

function deviceLanguage(): string {
  try {
    return pickLanguage(getLocales().map((l) => l.languageTag));
  } catch {
    return 'en';
  }
}

/** The language this device starts in: the one picked in Settings, else the phone's. */
export function startLanguage(): string {
  const saved = readLanguage();
  return saved && languageOf(saved) ? saved : deviceLanguage();
}

// Set before anything renders, so a module-level `t` (the error screen) is right too.
applyLanguage(startLanguage(), DICTIONARIES[startLanguage()]);

interface LanguageValue {
  language: AppLanguage;
  /** The languages titles are shown in, best first ("de", "en"). */
  titleLangs: string[];
  setLanguage: (code: string) => void;
  t: typeof t;
  tn: typeof tn;
  num: typeof num;
}

const Ctx = createContext<LanguageValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [code, setCode] = useState(() => currentLanguage().code);
  const setLanguage = useCallback((next: string) => {
    if (!languageOf(next)) return;
    writeLanguage(next);
    applyLanguage(next, DICTIONARIES[next]);
    setCode(next);
  }, []);
  const value = useMemo<LanguageValue>(() => {
    const language = languageOf(code) ?? APP_LANGUAGES[0];
    // New function identities per language, so a memoised child that takes `t` redraws.
    return {
      language,
      titleLangs: titleLanguagesForApp(code),
      setLanguage,
      t: (english, vars) => t(english, vars),
      tn: (one, other, n, vars) => tn(one, other, n, vars),
      num: (n) => num(n),
    };
  }, [code, setLanguage]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** `t`, `tn` and `num` in the current language, and a redraw when it changes. */
export function useT(): LanguageValue {
  const v = useContext(Ctx);
  if (v) return v;
  // Outside the provider (the website's server render, a test): the module's language.
  const language = currentLanguage();
  return { language, titleLangs: titleLanguagesForApp(language.code), setLanguage: () => {}, t, tn, num };
}

export { APP_LANGUAGES, t, tn, num, textRecord } from '~/lib/i18n/core';
