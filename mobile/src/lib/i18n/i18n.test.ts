/// <reference types="node" />
// Every text the app shows through `t` or `tn` has a translation in every full
// language, with the same placeholders, and no language keeps a text the app
// no longer shows. The texts are found by reading the calls in the source, so a
// call must spell its English text out as a literal. Where a file has a `t`
// of its own, it imports them as `tr` and `trn`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { APP_LANGUAGES, applyLanguage, pickLanguage, t, titleLanguagesForApp, tn, type Dictionary } from '~/lib/i18n/core';
import de from '~/lib/i18n/de';
import es from '~/lib/i18n/es';
import fr from '~/lib/i18n/fr';
import italian from '~/lib/i18n/it';
import ja from '~/lib/i18n/ja';
import pt from '~/lib/i18n/pt';
import zhHans from '~/lib/i18n/zh-Hans';

const FULL: Record<string, Dictionary> = { de, es, fr, it: italian, ja, pt, 'zh-Hans': zhHans };
const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !p.includes(`${path.sep}i18n${path.sep}`) ? [p] : [];
  });
}

const STR = String.raw`'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\`(?:[^\`\\$]|\\.)*\``;
const unquote = (s: string): string => (s[0] === '`' ? s.slice(1, -1).replace(/\\`/g, '`') : (JSON.parse(s[0] === "'" ? `"${s.slice(1, -1).replace(/\\'/g, "'").replace(/"/g, '\\"')}"` : s) as string));

interface Found { singles: Map<string, string>; plurals: Map<string, { one: string; where: string }>; bad: string[] }

function scan(): Found {
  const singles = new Map<string, string>();
  const plurals = new Map<string, { one: string; where: string }>();
  const bad: string[] = [];
  const callT = new RegExp(String.raw`(?<![\w.$])tr?\(\s*(${STR})?`, 'g');
  const callTn = new RegExp(String.raw`(?<![\w.$])tr?n\(\s*(${STR})?\s*,?\s*(${STR})?`, 'g');
  for (const file of files(SRC)) {
    const text = readFileSync(file, 'utf8');
    const rel = path.relative(SRC, file);
    for (const m of text.matchAll(callT)) {
      if (!m[1]) { bad.push(`${rel}: t( without a literal text`); continue; }
      singles.set(unquote(m[1]), rel);
    }
    for (const m of text.matchAll(callTn)) {
      if (!m[1] || !m[2]) { bad.push(`${rel}: tn( without two literal texts`); continue; }
      plurals.set(unquote(m[2]), { one: unquote(m[1]), where: rel });
    }
  }
  return { singles, plurals, bad };
}

const holes = (s: string): string => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

describe('the app texts', () => {
  const found = scan();

  it('are written out as literals at every call', () => {
    expect(found.bad).toEqual([]);
  });

  for (const [code, dict] of Object.entries(FULL)) {
    it(`are all in ${code}, with the same placeholders`, () => {
      const missing: string[] = [];
      const wrong: string[] = [];
      for (const [en, where] of found.singles) {
        const own = dict[en];
        if (typeof own !== 'string') { missing.push(`${where}: ${en}`); continue; }
        if (holes(own) !== holes(en)) wrong.push(`${en} -> ${own}`);
      }
      for (const [en, { one, where }] of found.plurals) {
        const own = dict[en];
        if (own === undefined) { missing.push(`${where}: ${en}`); continue; }
        const forms = typeof own === 'string' ? [own] : Object.values(own);
        for (const f of forms) if (holes(f) !== holes(en) && holes(f) !== holes(one)) wrong.push(`${en} -> ${f}`);
      }
      expect(missing).toEqual([]);
      expect(wrong).toEqual([]);
    });

    it(`${code} keeps no text the app no longer shows`, () => {
      const unused = Object.keys(dict).filter((k) => !found.singles.has(k) && !found.plurals.has(k));
      expect(unused).toEqual([]);
    });
  }
});

describe('a text written straight into a screen', () => {
  // The scans above read only the calls, so a bare `<Text>rated</Text>` stayed
  // English in every language (2026-12-23). Names stay as they are; the admin
  // screens, the reviewer's sign-in and the website's launch pages are English on purpose.
  const NAMES = new Set(['Fandex', 'BGG', 'Open Library', 'Hardcover']);
  it('does not exist', () => {
    const bare: string[] = [];
    for (const file of files(SRC)) {
      const rel = path.relative(SRC, file).split(path.sep).join('/');
      if (!rel.endsWith('.tsx') || /(^|\/)dev\/|LaunchPages|auth\/review\.tsx/.test(rel)) continue;
      const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const visit = (node: ts.Node): void => {
        const text = ts.isJsxText(node) ? node.text.trim() : '';
        if (/[A-Za-z]{2}/.test(text) && !NAMES.has(text)) bare.push(`${rel}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${text}`);
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    expect(bare).toEqual([]);
  });
});

describe('a text read at module load', () => {
  // A constant built when its module loads keeps the language of that moment:
  // a change in Settings would never reach it. Such a record is a `textRecord`,
  // or the text is read inside the function that shows it.
  it('does not exist', () => {
    const early: string[] = [];
    for (const file of files(SRC)) {
      const text = readFileSync(file, 'utf8');
      if (!/(?<![\w.$])tr?n?\(/.test(text)) continue;
      const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const visit = (node: ts.Node, inFn: boolean): void => {
        const fn = inFn || ts.isFunctionLike(node);
        if (!fn && ts.isCallExpression(node) && ts.isIdentifier(node.expression) && /^(t|tr|tn|trn)$/.test(node.expression.text)) {
          early.push(`${path.relative(SRC, file)}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
        }
        ts.forEachChild(node, (c) => visit(c, fn));
      };
      visit(sf, false);
    }
    expect(early).toEqual([]);
  });
});

describe('t and tn', () => {
  it('fill placeholders and fall back to English', () => {
    applyLanguage('de', { 'Hello {name}': 'Hallo {name}', '{n} titles': { one: '{n} Titel', other: '{n} Titel' } });
    expect(t('Hello {name}', { name: 'Nils' })).toBe('Hallo Nils');
    expect(t('Not translated')).toBe('Not translated');
    expect(tn('{n} title', '{n} titles', 1234)).toBe('1.234 Titel');
    applyLanguage('en', undefined);
    expect(tn('{n} title', '{n} titles', 1)).toBe('1 title');
    expect(tn('{n} title', '{n} titles', 2)).toBe('2 titles');
  });
});

describe('the language a first start picks', () => {
  it('follows the phone, English otherwise', () => {
    expect(pickLanguage(['de-DE'])).toBe('de');
    expect(pickLanguage(['zh-Hant-TW', 'ja-JP'])).toBe('ja');
    expect(pickLanguage(['zh-CN'])).toBe('zh-Hans');
    expect(pickLanguage(['nb-NO'])).toBe('no');
    expect(pickLanguage(['tr-TR'])).toBe('en');
    expect(pickLanguage([])).toBe('en');
  });

  it('shows titles in its own language, then English', () => {
    expect(titleLanguagesForApp('de')).toEqual(['de', 'en']);
    expect(titleLanguagesForApp('en')).toEqual(['en']);
    expect(titleLanguagesForApp('zh-Hans')).toEqual(['en']);
  });

  it('offers only languages a title can be stored in', async () => {
    const { TITLE_LANGUAGES } = await import('@/lib/titles');
    for (const l of APP_LANGUAGES) if (l.titleKey) expect(TITLE_LANGUAGES.has(l.titleKey)).toBe(true);
  });
});
