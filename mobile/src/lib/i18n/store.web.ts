// The web's half of store.ts: localStorage, which a private window may refuse.

export const LANGUAGE_KEY = 'fandex.language';

export function readLanguage(): string | null {
  try {
    return globalThis.localStorage?.getItem(LANGUAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

export function writeLanguage(code: string): void {
  try {
    globalThis.localStorage?.setItem(LANGUAGE_KEY, code);
  } catch { /* kept for this page only */ }
}
