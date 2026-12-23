import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  isZawgyi,
  zawgyiToUnicode,
  unicodeToZawgyi,
  unflattenObject,
  extractVariables,
  lintTranslations,
  scanSourceKeys,
} from '../tools.js';
import { isSafeFilePath, handleToolCall } from '../index.js';

describe('@jsonlink/mcp server & tools', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jsonlink-mcp-test-'));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('Zawgyi <-> Unicode conversion', () => {
    it('converts Zawgyi to valid Myanmar Unicode without corrupting e-vowel order', () => {
      const zawgyi = '\u1019\u1002\u1064\u101c\u102c\u1015\u102b'; // မဂၤလာပါ in Zawgyi
      expect(isZawgyi(zawgyi)).toBe(true);
      const unicode = zawgyiToUnicode(zawgyi);
      expect(isZawgyi(unicode)).toBe(false);
      expect(unicode).toBe('မင်္ဂလာပါ');

      const zgGreeting = '\u1031\u1010\u102c\u1004\u1039\u1038\u1015\u102b\u1010\u101a\u1039';
      const uniGreeting = zawgyiToUnicode(zgGreeting);
      expect(isZawgyi(uniGreeting)).toBe(false);
      expect(uniGreeting).toContain('\u1010\u1031\u102c');
    });

    it('round-trips standard Unicode through Zawgyi and back', () => {
      const uni = 'ကြိုဆိုပါတယ်';
      expect(isZawgyi(uni)).toBe(false);
      const zg = unicodeToZawgyi(uni);
      expect(isZawgyi(zg)).toBe(true);
      expect(zawgyiToUnicode(zg)).toBe(uni);
    });
  });

  describe('unflattenObject security', () => {
    it('blocks prototype pollution segments (__proto__, constructor, prototype)', () => {
      const res = unflattenObject({
        'safe.title': 'Hello',
        '__proto__.polluted': 'yes',
        'constructor.prototype.pwned': 'yes',
      });
      expect(res).toEqual({ safe: { title: 'Hello' } });
      expect(({} as any).polluted).toBeUndefined();
      expect(({} as any).pwned).toBeUndefined();
    });
  });

  describe('extractVariables parity', () => {
    it('skips ICU branch subclauses while extracting outer selector and nested #', () => {
      expect(extractVariables('{count, plural, one{# item} other{# items}}')).toEqual(['{count}', '#']);
      expect(extractVariables('{gender, select, male{He} other{They}}')).toEqual(['{gender}']);
      expect(extractVariables('{n, plural, one {Item} two {Pair} other {# of {total}}}')).toEqual([
        '{n}',
        '#',
        '{total}',
      ]);
      expect(extractVariables('Only one {item} left, id{id}')).toEqual(['{item}', '{id}']);
    });
  });

  describe('isSafeFilePath workspace confinement', () => {
    it('allows valid translation files inside workspace root and blocks traversal or hidden paths', () => {
      const localesFile = path.join(tempDir, 'en.json');
      fs.writeFileSync(localesFile, '{}', 'utf-8');

      expect(isSafeFilePath('en.json', tempDir)).toBe(true);
      expect(isSafeFilePath(localesFile, tempDir)).toBe(true);
      expect(isSafeFilePath('../secret.json', tempDir)).toBe(false);
      expect(isSafeFilePath('/etc/passwd', tempDir)).toBe(false);
      expect(isSafeFilePath('.git/config.json', tempDir)).toBe(false);
      expect(isSafeFilePath('.env', tempDir)).toBe(false);
    });
  });

  describe('handleToolCall', () => {
    it('lints nested locale files from JSONLINK_WORKSPACE, not the current directory', () => {
      fs.writeFileSync(
        path.join(tempDir, 'en.json'),
        JSON.stringify({ auth: { title: ' Hi', empty: null }, tips: ['a'] })
      );
      process.env.JSONLINK_WORKSPACE = tempDir;
      try {
        const report = handleToolCall('lint_translations', { filePath: 'en.json' });
        expect(report.totalKeys).toBe(3);
        expect(report.issues.map((i: any) => [i.key, i.category])).toEqual([
          ['auth.title', 'whitespace'],
          ['auth.empty', 'missing'],
        ]);
      } finally {
        delete process.env.JSONLINK_WORKSPACE;
      }
    });

    it('treats null cells as missing and accepts non-string cells', () => {
      const report = handleToolCall('lint_translations', {
        items: [{ key: 'a', en: 'Hi', my: null }, { key: 'b', en: 5, my: 5 }],
        languages: ['en', 'my'],
      });
      expect(report.issues.map((i: any) => i.category)).toEqual(['missing']);
    });

    it('parses JSON containing XML/PO snippets as JSON rather than misclassifying', () => {
      const jsonContent = JSON.stringify({
        hint: 'Use <string name="x">foo</string> or msgid "a" msgstr "b"',
      });
      const res = handleToolCall('read_translations', { content: jsonContent });
      expect(res.type).toBe('json-object');
      expect(res.keysCount).toBe(1);
    });

    it('unescapes literal backslash-n sequences in PO files properly', () => {
      const po = '#: app.path\nmsgid "Path"\nmsgstr "C:\\\\new\\\\line"\n';
      const res = handleToolCall('read_translations', { content: po });
      expect(res.type).toBe('gettext-po');
      expect(res.items[0].value).toBe('C:\\new\\line');
    });

    it('escapes XLIFF target-language and multi-line PO comments in export_bundle', () => {
      const xliffRes = handleToolCall('export_bundle', {
        items: [{ key: 'app.title', en: 'Title', my: 'ခေါင်းစဉ်' }],
        language: 'my"bad',
        format: 'xliff',
      });
      expect(xliffRes.fileContent).toContain('target-language="my&quot;bad"');

      const poRes = handleToolCall('export_bundle', {
        items: [{ key: 'app.title', en: 'Title', my: 'ခေါင်းစဉ်', description: 'Line 1\nLine 2' }],
        language: 'my',
        format: 'gettext-po',
      });
      expect(poRes.fileContent).toContain('#. Line 1\n#. Line 2\n');
    });

    it('parses iOS .strings linearly without ReDoS backtracking on pathological quotes', () => {
      const valid = '/* comment */\n"app.title" = "Hello \\"World\\"";\n';
      const parsed = handleToolCall('read_translations', { content: valid });
      expect(parsed.type).toBe('ios-strings');
      expect(parsed.items[0]).toEqual({ key: 'app.title', value: 'Hello "World"' });

      const start = performance.now();
      const pathological = '"\\a' + '\\"\\a'.repeat(10_000) + ' = ";';
      handleToolCall('read_translations', { content: pathological, filePath: undefined });
      expect(performance.now() - start).toBeLessThan(200);
    });

    it('checks maxLength and source code usedKeys in lintTranslations & scanSourceKeys', () => {
      const srcDir = path.join(tempDir, 'src');
      fs.mkdirSync(srcDir, { recursive: true });
      fs.writeFileSync(
        path.join(srcDir, 'App.tsx'),
        `export const View = () => t('btn.save') + i18n.t("missing.key");`
      );

      const usedKeys = scanSourceKeys(srcDir);
      expect(usedKeys).toContain('btn.save');
      expect(usedKeys).toContain('missing.key');

      const report = lintTranslations(
        [
          { key: 'btn.save', en: 'Save', my: 'သိမ်းဆည်းမည်', maxLength: 5 },
          { key: 'old.unused', en: 'Old', my: 'အဟောင်း' },
        ],
        ['en', 'my'],
        'en',
        { usedKeys }
      );

      expect(report.issues.some(i => i.category === 'max-length' && i.key === 'btn.save')).toBe(true);
      expect(report.issues.some(i => i.category === 'missing-in-locales' && i.key === 'missing.key')).toBe(true);
      expect(report.issues.some(i => i.category === 'unused-key' && i.key === 'old.unused')).toBe(true);
    });
  });
});
