import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  extractPlaceholders,
  isZawgyiDetected,
  runLint,
  scanSourceForTranslationKeys,
} from '../lint.js';

describe('Localization Linter (jsonlink lint)', () => {
  let tempDir: string;
  let localesDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jsonlink-lint-test-'));
    localesDir = path.join(tempDir, 'src', 'locales');
    fs.mkdirSync(localesDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('extractPlaceholders', () => {
    it('extracts simple and complex ICU placeholders', () => {
      expect(extractPlaceholders('Hello {name}, you have {count} items')).toEqual(['name', 'count']);
      expect(extractPlaceholders('{count, plural, =1 {One} other {Many}}')).toEqual(['count']);
      expect(extractPlaceholders('Plain text without variables')).toEqual([]);
    });

    it('extracts Mustache, printf, positional, formatted ICU, and plural # tokens', () => {
      expect(
        extractPlaceholders('Hi {{user}}, %1$s paid {amount, number, currency} ($1)')
      ).toEqual(['{{user}}', '%1$s', 'amount, number, currency', '$1']);
      expect(
        extractPlaceholders('{count, plural, one{# item} other{# items}}')
      ).toEqual(['count', '#']);
    });

    it('runs in linear time on unclosed ICU strings without polynomial ReDoS backtracking', () => {
      const start = performance.now();
      expect(extractPlaceholders('{{-,date,' + ' '.repeat(50_000))).toEqual([]);
      expect(extractPlaceholders('{a,date,'.repeat(5_000))).toEqual([]);
      const elapsedMs = performance.now() - start;

      expect(elapsedMs).toBeLessThan(500);
      expect(extractPlaceholders('{amount, number, currency} {d, date, short}')).toEqual([
        'amount, number, currency',
        'd, date, short',
      ]);
    });
  });

  describe('isZawgyiDetected', () => {
    it('identifies Zawgyi legacy encoding correctly', () => {
      // Zawgyi encoding with e-vowel preceding consonant (မင်္ဂလာပါ in Zawgyi: မင္ဂလာပါ with 1064)
      const zawgyiText = '\u1019\u1064\u1002\u101c\u102c\u1018\u102c';
      expect(isZawgyiDetected(zawgyiText)).toBe(true);

      // Clean Standard Unicode: မင်္ဂလာပါ (\u1019\u1004\u103a\u1038\u1002\u101c\u102c\u1017\u102c)
      const unicodeText = 'မင်္ဂလာပါ';
      expect(isZawgyiDetected(unicodeText)).toBe(false);
    });

    it('does not flag everyday Unicode words', () => {
      for (const word of ['နေရာ', 'ကျန်းမာရေး', 'ကြိုဆိုပါသည်', 'ဖြေကြားပါ', 'သိမ်းပါ']) {
        expect(isZawgyiDetected(word), word).toBe(false);
      }
    });
  });

  describe('runLint execution', () => {
    it('reports a locale file with a JSON syntax error', () => {
      fs.writeFileSync(path.join(localesDir, 'en.json'), '{"a":"A"}');
      fs.writeFileSync(path.join(localesDir, 'my.json'), '{"a":"A",}');
      const result = runLint(path.dirname(localesDir), localesDir);
      expect(result.success).toBe(false);
      expect(result.issues[0]).toMatchObject({ type: 'invalid_json', language: 'my' });
    });

    it('passes when all keys and placeholders are synchronized', () => {
      fs.writeFileSync(
        path.join(localesDir, 'en.json'),
        JSON.stringify({ 'auth.welcome': 'Welcome {user}!' })
      );
      fs.writeFileSync(
        path.join(localesDir, 'my.json'),
        JSON.stringify({ 'auth.welcome': 'ကြိုဆိုပါတယ် {user}!' })
      );

      const result = runLint(tempDir);
      expect(result.success).toBe(true);
      expect(result.errorCount).toBe(0);
      expect(result.totalKeys).toBe(1);
    });

    it('detects missing keys across target locales', () => {
      fs.writeFileSync(
        path.join(localesDir, 'en.json'),
        JSON.stringify({ 'app.title': 'Dashboard', 'app.logout': 'Sign Out' })
      );
      fs.writeFileSync(
        path.join(localesDir, 'my.json'),
        JSON.stringify({ 'app.title': 'ဒက်ရှ်ဘုတ်' })
      );

      const result = runLint(tempDir);
      expect(result.success).toBe(false);
      expect(result.errorCount).toBe(1);
      expect(result.issues[0].type).toBe('missing_key');
      expect(result.issues[0].key).toBe('app.logout');
      expect(result.issues[0].language).toBe('my');
    });

    it('detects ICU placeholder mismatches', () => {
      fs.writeFileSync(
        path.join(localesDir, 'en.json'),
        JSON.stringify({ 'items.count': 'You have {count} items' })
      );
      fs.writeFileSync(
        path.join(localesDir, 'my.json'),
        JSON.stringify({ 'items.count': 'သင့်တွင် ပစ္စည်းများရှိပါသည်' }) // missing {count}
      );

      const result = runLint(tempDir);
      expect(result.success).toBe(false);
      expect(result.errorCount).toBe(1);
      expect(result.issues[0].type).toBe('placeholder_mismatch');
      expect(result.issues[0].key).toBe('items.count');
    });

    it('warns on extra placeholders without failing lint and supports ignoreExtraVariables', () => {
      fs.writeFileSync(
        path.join(localesDir, 'en.json'),
        JSON.stringify({ 'items.found': 'Found {count} items' })
      );
      fs.writeFileSync(
        path.join(localesDir, 'zh.json'),
        JSON.stringify({ 'items.found': '找到 {count} 条 {extra}' })
      );

      const warnResult = runLint(tempDir);
      expect(warnResult.success).toBe(true);
      expect(warnResult.errorCount).toBe(0);
      expect(warnResult.warningCount).toBe(1);
      expect(warnResult.issues[0].type).toBe('placeholder_mismatch');
      expect(warnResult.issues[0].severity).toBe('warning');
      expect(warnResult.issues[0].message).toContain('{extra}');

      const ignoredResult = runLint(tempDir, undefined, { ignoreExtraVariables: true });
      expect(ignoredResult.success).toBe(true);
      expect(ignoredResult.warningCount).toBe(0);
      expect(ignoredResult.issues).toHaveLength(0);
    });

    it('passes legitimate reordered placeholders without warnings', () => {
      fs.writeFileSync(
        path.join(localesDir, 'en.json'),
        JSON.stringify({ 'items.author': '{author} found {count} items' })
      );
      fs.writeFileSync(
        path.join(localesDir, 'zh.json'),
        JSON.stringify({ 'items.author': '共找到 {count} 条（作者：{author}）' })
      );

      const result = runLint(tempDir);
      expect(result.success).toBe(true);
      expect(result.errorCount).toBe(0);
      expect(result.warningCount).toBe(0);
      expect(result.issues).toHaveLength(0);
    });

    it('detects missing # in ICU plurals and warns on extra %s printf tokens', () => {
      fs.writeFileSync(
        path.join(localesDir, 'en.json'),
        JSON.stringify({
          'items.plural': '{count, plural, one{# item} other{# items}}',
          'items.greeting': 'Hello {{user}}',
        })
      );
      fs.writeFileSync(
        path.join(localesDir, 'zh.json'),
        JSON.stringify({
          'items.plural': '{count, plural, other{很多项目}}',
          'items.greeting': '你好 {{user}} %s',
        })
      );

      const result = runLint(tempDir);
      expect(result.success).toBe(false);
      expect(result.errorCount).toBe(1);
      expect(result.warningCount).toBe(1);
      expect(result.issues.find(i => i.key === 'items.plural')?.message).toContain('#');
      expect(result.issues.find(i => i.key === 'items.greeting')?.message).toContain('%s');
    });

    it('scans source files for unused_key and missing_in_locales when scanDir is provided', () => {
      fs.writeFileSync(
        path.join(localesDir, 'en.json'),
        JSON.stringify({ 'app.title': 'Home', 'legacy.unused': 'Old text' })
      );
      fs.writeFileSync(
        path.join(localesDir, 'my.json'),
        JSON.stringify({ 'app.title': 'ပင်မ', 'legacy.unused': 'အဟောင်း' })
      );
      fs.writeFileSync(
        path.join(tempDir, 'src', 'App.tsx'),
        `export function App() { return t('app.title') + i18n.t("missing.cta"); }`
      );

      const scanned = scanSourceForTranslationKeys(path.join(tempDir, 'src'));
      expect(scanned.has('app.title')).toBe(true);
      expect(scanned.has('missing.cta')).toBe(true);

      const result = runLint(tempDir, undefined, { scanDir: 'src' });
      expect(result.success).toBe(false);
      expect(result.issues.some(i => i.type === 'missing_in_locales' && i.key === 'missing.cta')).toBe(true);
      expect(result.issues.some(i => i.type === 'unused_key' && i.key === 'legacy.unused')).toBe(true);
    });
  });
});
