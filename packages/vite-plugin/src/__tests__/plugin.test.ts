import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  flattenObject,
  unflattenObject,
  readLocalesFromDisk,
  writeLocalesToDisk,
  generateI18nTs,
  isJsonLinkGeneratedI18n,
  JSONLINK_I18N_MARKER,
} from '../fsUtils.js';
import { jsonLink } from '../plugin.js';
import { getDashboardHtml } from '../dashboardHtml.js';

describe('Vite Plugin fsUtils & Middleware', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jsonlink-fs-test-'));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('flattenObject and unflattenObject', () => {
    it('flattens nested objects into dotted keys', () => {
      const nested = {
        auth: {
          login: {
            title: 'Sign In',
            button: 'Submit',
          },
        },
        common: 'OK',
      };
      const flat = flattenObject(nested);
      expect(flat['auth.login.title']).toBe('Sign In');
      expect(flat['auth.login.button']).toBe('Submit');
      expect(flat['common']).toBe('OK');
    });

    it('unflattens dotted keys back into a nested object', () => {
      const flat = {
        'auth.login.title': 'Sign In',
        'auth.login.button': 'Submit',
      };
      const nested = unflattenObject(flat);
      expect(nested.auth.login.title).toBe('Sign In');
      expect(nested.auth.login.button).toBe('Submit');
    });

    it('neutralizes prototype pollution keys in unflattenObject', () => {
      const malicious = {
        'safe.field': 'ok',
        '__proto__.hacked': 'danger',
        'constructor.prototype.bad': 'danger2',
      };
      const res = unflattenObject(malicious);
      expect(res).toEqual({ safe: { field: 'ok' } });
      expect(({} as any).hacked).toBeUndefined();
      expect(({} as any).bad).toBeUndefined();
    });
  });

  describe('readLocalesFromDisk and writeLocalesToDisk', () => {
    it('reads empty state if directory does not exist', () => {
      const nonExistent = path.join(tempDir, 'does-not-exist');
      const { languages, records } = readLocalesFromDisk(nonExistent);
      expect(languages).toEqual([]);
      expect(records).toEqual([]);
    });

    it('writes and reads back multiple translation files', () => {
      const localesDir = path.join(tempDir, 'locales');
      const records = [
        { key: 'app.title', en: 'App', my: 'အက်ပ်' },
        { key: 'btn.save', en: 'Save', my: 'သိမ်းမည်' },
      ];
      const languages = ['en', 'my'];

      const { updatedFiles } = writeLocalesToDisk(localesDir, records, languages, false, 2);
      expect(updatedFiles.length).toBe(3); // en.json, my.json, translations.d.ts
      expect(fs.existsSync(path.join(localesDir, 'en.json'))).toBe(true);
      expect(fs.existsSync(path.join(localesDir, 'my.json'))).toBe(true);
      expect(fs.existsSync(path.join(localesDir, 'translations.d.ts'))).toBe(true);

      const dtsContent = fs.readFileSync(path.join(localesDir, 'translations.d.ts'), 'utf-8');
      expect(dtsContent).toContain('"app.title"');
      expect(dtsContent).toContain('"btn.save"');
      expect(dtsContent).toContain('"en" | "my"');

      const readBack = readLocalesFromDisk(localesDir, false);
      expect(readBack.languages.sort()).toEqual(['en', 'my'].sort());
      expect(readBack.records.length).toBe(2);

      const titleRecord = readBack.records.find(r => r.key === 'app.title');
      expect(titleRecord?.en).toBe('App');
      expect(titleRecord?.my).toBe('အက်ပ်');
    });

    it('updates translations.d.ts when a key or language is removed/edited', () => {
      const localesDir = path.join(tempDir, 'locales-edit');
      const initialRecords = [
        { key: 'app.title', en: 'App', my: 'အက်ပ်' },
        { key: 'auth.welcome', en: 'Welcome', my: 'ကြိုဆိုပါတယ်' },
      ];
      writeLocalesToDisk(localesDir, initialRecords, ['en', 'my'], false, 2);

      // Now simulate user deleting auth.welcome and adding ja
      const updatedRecords = [
        { key: 'app.title', en: 'App Updated', ja: 'アプリ' },
      ];
      writeLocalesToDisk(localesDir, updatedRecords, ['en', 'ja'], false, 2, { removedLanguages: ['my'] });

      // Verify my.json was removed from disk because the user deleted 'my'
      expect(fs.existsSync(path.join(localesDir, 'my.json'))).toBe(false);
      expect(fs.existsSync(path.join(localesDir, 'ja.json'))).toBe(true);

      // Verify translations.d.ts has new key, removed old key, and new language union
      const dtsContent = fs.readFileSync(path.join(localesDir, 'translations.d.ts'), 'utf-8');
      expect(dtsContent).toContain('"app.title"');
      expect(dtsContent).not.toContain('"auth.welcome"');
      expect(dtsContent).toContain('"en" | "ja"');
      expect(dtsContent).not.toContain('"my"');
    });

    describe('preserving files on disk', () => {
      let dir: string;
      const read = (lang: string) => fs.readFileSync(path.join(dir, `${lang}.json`), 'utf-8');
      const write = (lang: string, data: unknown) =>
        fs.writeFileSync(
          path.join(dir, `${lang}.json`),
          typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n'
        );

      beforeEach(() => {
        dir = path.join(tempDir, 'locales-preserve');
        fs.mkdirSync(dir, { recursive: true });
      });

      it('leaves files byte-identical when nothing was edited', () => {
        write('en', { nav: { home: 'Home', tips: ['a', 'b'] }, max: 5, on: true, none: null, empty: {}, 'x.y': 'lit' });
        write('my', { nav: { home: 'ပင်မ' } });
        const before = [read('en'), read('my')];

        const { records, languages } = readLocalesFromDisk(dir);
        writeLocalesToDisk(dir, records, languages);

        expect([read('en'), read('my')]).toEqual(before);
      });

      it('changes only the edited value and nests new keys in nested files', () => {
        write('en', { nav: { home: 'Home', tips: ['a', 'b'] }, max: 5 });
        const { records, languages } = readLocalesFromDisk(dir);
        records.find(r => r.key === 'nav.home')!.en = 'Start';
        records.find(r => r.key === 'nav.tips')!.en = '["a","c"]';
        records.push({ key: 'nav.about', en: 'About' });
        writeLocalesToDisk(dir, records, languages);

        expect(JSON.parse(read('en'))).toEqual({
          nav: { home: 'Start', tips: ['a', 'c'], about: 'About' },
          max: 5,
        });
      });

      it('never overwrites a file with a JSON syntax error', () => {
        const broken = '{"nav":{"home":"ပင်မ"},}';
        write('en', { title: 'App' });
        write('my', broken);

        const { records, languages, invalidFiles } = readLocalesFromDisk(dir);
        expect(languages).toEqual(['en']);
        expect(invalidFiles).toEqual(['my.json']);

        const { skippedFiles } = writeLocalesToDisk(dir, records, ['en', 'my']);
        expect(skippedFiles).toEqual(['my.json']);
        expect(read('my')).toBe(broken);
      });

      it('keeps locale files that are missing from the payload', () => {
        write('en', { title: 'App' });
        write('ja', { title: 'アプリ' });
        writeLocalesToDisk(dir, [{ key: 'title', en: 'App 2' }], ['en']);
        expect(JSON.parse(read('ja'))).toEqual({ title: 'アプリ' });
      });

      it('keeps both keys when one is a prefix of the other', () => {
        for (const keys of [['a', 'a.b'], ['a.b', 'a']]) {
          write('en', {});
          writeLocalesToDisk(dir, keys.map(key => ({ key, en: key })), ['en'], true);
          expect(readLocalesFromDisk(dir).records.map(r => r.key).sort()).toEqual(['a', 'a.b']);
        }
      });
    });

    it('does not overwrite a custom i18n.ts that lacks the JSON Link marker', () => {
      const localesDir = path.join(tempDir, 'locales-custom-i18n');
      fs.mkdirSync(localesDir, { recursive: true });
      const custom = `export function t(key: string) { return key; }\n`;
      fs.writeFileSync(path.join(localesDir, 'i18n.ts'), custom, 'utf-8');

      writeLocalesToDisk(
        localesDir,
        [{ key: 'app.title', en: 'App' }],
        ['en'],
        false,
        2
      );

      const after = fs.readFileSync(path.join(localesDir, 'i18n.ts'), 'utf-8');
      expect(after).toBe(custom);
      expect(isJsonLinkGeneratedI18n(after)).toBe(false);
    });

    it('regenerates i18n.ts when the JSON Link marker is present', () => {
      const localesDir = path.join(tempDir, 'locales-owned-i18n');
      fs.mkdirSync(localesDir, { recursive: true });
      fs.writeFileSync(
        path.join(localesDir, 'i18n.ts'),
        generateI18nTs(['en']),
        'utf-8'
      );

      writeLocalesToDisk(
        localesDir,
        [{ key: 'app.title', en: 'App', ja: 'アプリ' }],
        ['en', 'ja'],
        false,
        2
      );

      const after = fs.readFileSync(path.join(localesDir, 'i18n.ts'), 'utf-8');
      expect(after).toContain(JSONLINK_I18N_MARKER);
      expect(after).toContain('"ja"');
    });

    it('rejects invalid language codes in writeLocalesToDisk', () => {
      const localesDir = path.join(tempDir, 'locales-invalid-lang');
      expect(() =>
        writeLocalesToDisk(localesDir, [{ key: 'k', en: 'v' }], ['../evil'], false, 2)
      ).toThrow(/Invalid language code/);
      expect(() =>
        writeLocalesToDisk(localesDir, [{ key: 'k', en: 'v' }], ["en';alert(1)//"], false, 2)
      ).toThrow(/Invalid language code/);
    });
  });

  describe('jsonLink plugin security & middleware', () => {
    function createMiddleware(localesRel = './locales') {
      const plugin = jsonLink({ localesDir: localesRel });
      (plugin as any).configResolved({ root: tempDir });
      let handler: ((req: IncomingMessage, res: ServerResponse, next: () => void) => void) | null = null;
      (plugin as any).configureServer({
        middlewares: {
          use: (fn: any) => {
            handler = fn;
          },
        },
      });
      return handler!;
    }

    function runReq(
      handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void,
      opts: { method: string; url: string; headers?: Record<string, string>; body?: string }
    ): Promise<{ statusCode: number; body: string; calledNext: boolean }> {
      return new Promise(resolve => {
        const req = new EventEmitter() as any;
        req.method = opts.method;
        req.url = opts.url;
        req.headers = opts.headers || {};

        let resBody = '';
        let calledNext = false;
        const res = {
          statusCode: 200,
          setHeader: () => {},
          end: (chunk?: any) => {
            if (chunk) resBody += String(chunk);
            resolve({ statusCode: res.statusCode, body: resBody, calledNext });
          },
        } as any;

        handler(req, res, () => {
          calledNext = true;
          resolve({ statusCode: res.statusCode, body: resBody, calledNext });
        });

        if (opts.body !== undefined) {
          queueMicrotask(() => {
            req.emit('data', opts.body);
            req.emit('end');
          });
        }
      });
    }

    it('creates a Vite plugin with name vite-plugin-json-link and apply serve', () => {
      const plugin = jsonLink({ localesDir: './locales' });
      expect(plugin.name).toBe('vite-plugin-json-link');
      expect(plugin.apply).toBe('serve');
      expect(typeof plugin.configureServer).toBe('function');
    });

    it('blocks cross-origin and non-JSON POST /__jsonlink/api/locales writes', async () => {
      const handler = createMiddleware();

      const nonJson = await runReq(handler, {
        method: 'POST',
        url: '/__jsonlink/api/locales',
        headers: { 'content-type': 'text/plain', host: 'localhost:5173' },
        body: '{}',
      });
      expect(nonJson.statusCode).toBe(403);

      const crossOrigin = await runReq(handler, {
        method: 'POST',
        url: '/__jsonlink/api/locales',
        headers: {
          'content-type': 'application/json',
          host: 'localhost:5173',
          origin: 'https://evil.example',
        },
        body: '{}',
      });
      expect(crossOrigin.statusCode).toBe(403);

      const crossSite = await runReq(handler, {
        method: 'POST',
        url: '/__jsonlink/api/locales',
        headers: {
          'content-type': 'application/json',
          host: 'localhost:5173',
          'sec-fetch-site': 'cross-site',
        },
        body: '{}',
      });
      expect(crossSite.statusCode).toBe(403);
    });

    it('allows same-origin JSON POST and rejects invalid language codes with 400', async () => {
      const handler = createMiddleware();

      const badLang = await runReq(handler, {
        method: 'POST',
        url: '/__jsonlink/api/locales',
        headers: {
          'content-type': 'application/json',
          host: 'localhost:5173',
          origin: 'http://localhost:5173',
        },
        body: JSON.stringify({ languages: ['../pwn'], records: [] }),
      });
      expect(badLang.statusCode).toBe(400);

      const ok = await runReq(handler, {
        method: 'POST',
        url: '/__jsonlink/api/locales',
        headers: {
          'content-type': 'application/json',
          host: 'localhost:5173',
          origin: 'http://localhost:5173',
        },
        body: JSON.stringify({ languages: ['en'], records: [{ key: 'app.title', en: 'Hello' }] }),
      });
      expect(ok.statusCode).toBe(200);
      expect(JSON.parse(ok.body).success).toBe(true);
      expect(fs.existsSync(path.join(tempDir, 'locales', 'en.json'))).toBe(true);
    });

    it('sanitizes fallback dashboard HTML without Google Fonts or inline JS string handlers', () => {
      const html = getDashboardHtml('/__jsonlink', 'locales<script>alert(1)</script>');
      expect(html).not.toContain('fonts.googleapis.com');
      expect(html).not.toContain('onclick="deleteLanguage(');
      expect(html).toContain('locales&lt;script&gt;alert(1)&lt;/script&gt;');
    });
  });
});
