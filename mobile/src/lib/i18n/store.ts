// Where the device keeps its app language: expo-sqlite's key-value store, read
// synchronously, so the first frame is already in the chosen language. On the
// web it is localStorage (store.web.ts). Not the account: a phone and a laptop
// may well want different languages, and a signed-out visitor picks one too.

import Storage from 'expo-sqlite/kv-store';

export const LANGUAGE_KEY = 'fandex.language';

export function readLanguage(): string | null {
  try {
    return Storage.getItemSync(LANGUAGE_KEY);
  } catch {
    return null;
  }
}

export function writeLanguage(code: string): void {
  try {
    Storage.setItemSync(LANGUAGE_KEY, code);
  } catch { /* kept for this run only */ }
}
