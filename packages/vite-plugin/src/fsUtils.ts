import fs from 'node:fs';
import path from 'node:path';
import { TranslationRecord } from './types.js';

const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** String form of a JSON leaf. Arrays use JSON text so they survive a round trip. */
function leafToString(value: unknown): string {
  if (value === undefined || value === null) return '';
  return Array.isArray(value) ? JSON.stringify(value) : String(value);
}

/**
 * Flattens a nested object into dotted keys: { a: { b: "c" } } -> { "a.b": "c" }
 */
export function flattenObject(obj: Record<string, any>, prefix = ''): Record<string, string> {
  const result: Record<string, string> = {};

  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(value)) {
      Object.assign(result, flattenObject(value, fullKey));
    } else {
      result[fullKey] = leafToString(value);
    }
  }

  return result;
}

/**
 * Unflattens dotted keys into a nested object: { "a.b": "c" } -> { a: { b: "c" } }
 */
export function unflattenObject(flat: Record<string, string>): Record<string, any> {
  const result: Record<string, any> = {};

  for (const [fullKey, value] of Object.entries(flat)) {
    const parts = fullKey.split('.');

    // Guard against Prototype Pollution (CWE-1321)
    if (parts.some(p => p === '__proto__' || p === 'constructor' || p === 'prototype')) {
      continue;
    }

    let current = result;

    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (!current[part] || typeof current[part] !== 'object') {
        current[part] = {};
      }
      current = current[part];
    }

    current[parts[parts.length - 1]] = value;
  }

  return result;
}

type LocaleFile =
  | { status: 'missing' }
  | { status: 'invalid' }
  | { status: 'ok'; data: Record<string, any> };

function loadLocaleFile(filePath: string): LocaleFile {
  if (!fs.existsSync(filePath)) return { status: 'missing' };
  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, ''));
    return isPlainObject(data) ? { status: 'ok', data } : { status: 'invalid' };
  } catch {
    return { status: 'invalid' };
  }
}

function listLocaleFiles(resolvedDir: string): string[] {
  if (!fs.existsSync(resolvedDir)) return [];
  return fs.readdirSync(resolvedDir).filter(f => f.endsWith('.json') && !f.startsWith('.'));
}

/**
 * Reads all translation JSON files in the specified directory.
 * Files that are not a valid JSON object are left out of `languages` and reported in
 * `invalidFiles`, so a later save cannot mistake them for empty locales.
 */
export function readLocalesFromDisk(
  resolvedDir: string,
  _nested?: boolean
): { languages: string[]; records: TranslationRecord[]; invalidFiles: string[] } {
  const languages: string[] = [];
  const invalidFiles: string[] = [];
  const keyMap = new Map<string, TranslationRecord>();

  for (const fileName of listLocaleFiles(resolvedDir)) {
    const file = loadLocaleFile(path.join(resolvedDir, fileName));
    if (file.status !== 'ok') {
      invalidFiles.push(fileName);
      continue;
    }

    const lang = path.basename(fileName, '.json');
    languages.push(lang);
    for (const [key, val] of Object.entries(flattenObject(file.data))) {
      if (!keyMap.has(key)) {
        keyMap.set(key, { key });
      }
      keyMap.get(key)![lang] = val;
    }
  }

  return { languages, records: Array.from(keyMap.values()), invalidFiles };
}

/** Converts an edited string back to an array when the value on disk was an array. */
function restoreLeafType(value: string, original: unknown): unknown {
  if (!Array.isArray(original)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : value;
  } catch {
    return value;
  }
}

function insertKey(
  target: Record<string, any>,
  key: string,
  value: unknown,
  nested: boolean,
  allKeys: Set<string>
): void {
  const parts = key.split('.');
  if (parts.some(p => FORBIDDEN_SEGMENTS.has(p))) return;

  // "a" and "a.b" cannot both be nested, so "a.b" stays a literal dotted key.
  const hasLeafParent = parts.some((_, i) => i > 0 && allKeys.has(parts.slice(0, i).join('.')));
  if (!nested || hasLeafParent) {
    target[key] = value;
    return;
  }

  let current = target;
  for (const part of parts.slice(0, -1)) {
    if (!isPlainObject(current[part])) current[part] = {};
    current = current[part];
  }
  current[parts[parts.length - 1]] = value;
}

/**
 * Merges edited values into the parsed file. Values that were not edited keep their original
 * JSON type. With `nested` undefined the structure and key order of the file are kept too.
 */
function mergeLocaleData(
  original: Record<string, any>,
  edited: Record<string, string>,
  nested: boolean | undefined,
  nestedForNewKeys: boolean,
  keysOnDisk: Set<string>
): Record<string, any> {
  const originalFlat = flattenObject(original);
  const allKeys = new Set(Object.keys(edited));
  const written = new Set<string>();
  const result: Record<string, any> = {};

  const visit = (node: Record<string, any>, prefix: string): Record<string, any> => {
    const out: Record<string, any> = prefix || nested !== undefined ? {} : result;
    for (const [segment, value] of Object.entries(node)) {
      if (FORBIDDEN_SEGMENTS.has(segment)) continue;
      const fullKey = prefix ? `${prefix}.${segment}` : segment;
      if (isPlainObject(value)) {
        const child = visit(value, fullKey);
        if (Object.keys(child).length > 0 || Object.keys(value).length === 0) out[segment] = child;
        continue;
      }
      if (!allKeys.has(fullKey)) continue;
      const next =
        edited[fullKey] === originalFlat[fullKey] ? value : restoreLeafType(edited[fullKey], value);
      written.add(fullKey);
      if (nested === undefined) {
        out[segment] = next;
      } else {
        insertKey(result, fullKey, next, nested, allKeys);
      }
    }
    return out;
  };
  visit(original, '');

  for (const [key, value] of Object.entries(edited)) {
    if (written.has(key)) continue;
    // The key was already missing from this file and is still untranslated: keep it missing
    // so the runtime falls back to the default language instead of rendering "".
    if (value === '' && keysOnDisk.has(key)) continue;
    insertKey(result, key, value, nested ?? nestedForNewKeys, allKeys);
  }

  return result;
}

/**
 * Generates translations.d.ts type definitions from existing keys and languages.
 */
export function generateTranslationsDts(keys: string[], languages: string[]): string {
  const langUnion = languages.length > 0
    ? languages.map(l => JSON.stringify(l)).join(' | ')
    : 'string';

  const keyUnion = keys.length > 0
    ? keys.map(k => `  | ${JSON.stringify(k)}`).join('\n')
    : '  | string';

  return `export type SupportedLanguage = ${langUnion};

export type TranslationKey =
${keyUnion};

export interface TranslationDictionary {
  [key: string]: string;
}
`;
}

export const JSONLINK_I18N_MARKER = 'jsonlink:generated';

export function isJsonLinkGeneratedI18n(content: string): boolean {
  if (!content) return false;
  if (content.includes(JSONLINK_I18N_MARKER)) return true;
  // Legacy loaders written before the marker: unique generated fingerprint
  return (
    content.includes('export function useTranslation()') &&
    content.includes('from \'./translations\'') &&
    content.includes('if (import.meta.hot)')
  );
}

const SAFE_LANG_CODE_REGEX = /^[a-zA-Z0-9_-]{1,32}$/;

/**
 * Validates that a language code is safe for filenames and TypeScript identifiers.
 */
export function isValidLanguageCode(lang: string): boolean {
  return typeof lang === 'string' && SAFE_LANG_CODE_REGEX.test(lang);
}

/**
 * Generates reactive i18n.ts client loader for the given languages.
 */
export function generateI18nTs(languages: string[]): string {
  const safeLanguages = languages.filter(isValidLanguageCode);
  const sanitizeIdentifier = (lang: string) => {
    const cleaned = lang.replace(/[^a-zA-Z0-9_$]/g, '_');
    return /^[0-9]/.test(cleaned) ? `_${cleaned}` : cleaned;
  };

  const imports = safeLanguages
    .map(l => `import ${sanitizeIdentifier(l)} from ${JSON.stringify(`./${l}.json`)};`)
    .join('\n');

  const langArray = safeLanguages.map(l => JSON.stringify(l)).join(', ');

  const resourceEntries = safeLanguages
    .map(l => `  ${JSON.stringify(l)}: ${sanitizeIdentifier(l)},`)
    .join('\n');

  const defaultLang = safeLanguages.includes('en') ? 'en' : (safeLanguages[0] || 'en');
  const defaultLangLiteral = JSON.stringify(defaultLang);

  return `/* ${JSONLINK_I18N_MARKER} — JSON Link regenerates this file on save */
import { useSyncExternalStore } from 'react';
import type { SupportedLanguage, TranslationKey } from './translations';
${imports}

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [${langArray}];

export const resources: Record<SupportedLanguage, Record<string, any>> = {
${resourceEntries}
};

let currentLanguage: SupportedLanguage = ${defaultLangLiteral};
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

export function setLanguage(lang: SupportedLanguage): void {
  if (resources[lang]) {
    currentLanguage = lang;
    notify();
  }
}

export function getLanguage(): SupportedLanguage {
  return currentLanguage;
}

export function updateTranslation(key: string, value: string, lang?: SupportedLanguage): void {
  const targetLang = lang || currentLanguage;
  if (!resources[targetLang]) return;
  resources[targetLang][key] = value;
  notify();
}

function resolveValue(obj: Record<string, any>, key: string): string | undefined {
  if (!obj) return undefined;
  if (obj[key] !== undefined) return String(obj[key]);
  const parts = key.split('.');
  let current: any = obj;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = current[part];
    } else {
      return undefined;
    }
  }
  return typeof current === 'string' ? current : undefined;
}

export function t(
  key: TranslationKey | (string & {}),
  params?: Record<string, string | number>,
  lang?: SupportedLanguage
): string {
  const activeLang = lang || currentLanguage;
  const dict = resources[activeLang] || resources[${defaultLangLiteral}] || {};
  let text = resolveValue(dict, key);

  if (text === undefined) {
    text = resolveValue(resources[${defaultLangLiteral}] || {}, key) ?? key;
  }

  if (params && typeof text === 'string') {
    return text.replace(/\\{([a-zA-Z0-9_]+)\\}/g, (_, varName) => {
      return params[varName] !== undefined ? String(params[varName]) : \`{\${varName}}\`;
    });
  }

  return text;
}

export function useTranslation() {
  const lang = useSyncExternalStore(
    (callback) => {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    () => currentLanguage
  );

  return {
    t,
    language: lang,
    setLanguage,
    languages: SUPPORTED_LANGUAGES,
  };
}

if (import.meta.hot) {
  import.meta.hot.accept((newModule) => {
    if (newModule) notify();
  });
}
`;
}

export interface WriteLocalesOptions {
  /** Languages the user explicitly deleted. No other locale file is ever removed. */
  removedLanguages?: string[];
}

/**
 * Writes translation records back to each [lang].json file on disk and
 * auto-syncs translations.d.ts and i18n.ts.
 *
 * `nested` undefined keeps the structure each file already has. Files that are not valid
 * JSON are never overwritten; they are returned in `skippedFiles`.
 */
export function writeLocalesToDisk(
  resolvedDir: string,
  records: TranslationRecord[],
  languages: string[],
  nested?: boolean,
  indent = 2,
  options: WriteLocalesOptions = {}
): { updatedFiles: string[]; skippedFiles: string[] } {
  const removedLanguages = options.removedLanguages ?? [];
  for (const lang of [...languages, ...removedLanguages]) {
    if (!isValidLanguageCode(lang)) {
      throw new Error(`Invalid language code: ${lang}`);
    }
  }

  const resolvedRoot = path.resolve(resolvedDir);
  if (!fs.existsSync(resolvedRoot)) {
    fs.mkdirSync(resolvedRoot, { recursive: true });
  }

  const localePath = (lang: string) => {
    const filePath = path.resolve(resolvedRoot, `${lang}.json`);
    if (!filePath.startsWith(resolvedRoot + path.sep)) {
      throw new Error(`Refusing to write outside locales directory: ${lang}`);
    }
    return filePath;
  };

  const updatedFiles: string[] = [];
  const skippedFiles: string[] = [];

  // 1. Remove only the languages the user deleted
  for (const lang of removedLanguages) {
    if (!languages.includes(lang)) {
      fs.rmSync(localePath(lang), { force: true });
    }
  }

  // 2. Load what is on disk before writing anything
  const invalidLanguages: string[] = [];
  const keysOnDisk = new Set<string>();
  let diskIsNested = false;
  for (const fileName of listLocaleFiles(resolvedRoot)) {
    const file = loadLocaleFile(path.join(resolvedRoot, fileName));
    if (file.status !== 'ok') {
      invalidLanguages.push(path.basename(fileName, '.json'));
      continue;
    }
    Object.keys(flattenObject(file.data)).forEach(key => keysOnDisk.add(key));
    diskIsNested ||= Object.values(file.data).some(isPlainObject);
  }

  // 3. Write each language JSON
  for (const lang of languages) {
    const filePath = localePath(lang);
    const file = loadLocaleFile(filePath);
    if (file.status === 'invalid') {
      skippedFiles.push(path.basename(filePath));
      continue;
    }

    const edited: Record<string, string> = Object.create(null);
    for (const item of records) {
      if (item.key) {
        edited[item.key] = item[lang] ?? '';
      }
    }

    const original = file.status === 'ok' ? file.data : {};
    const originalIsNested = Object.values(original).some(isPlainObject);
    const outputData = mergeLocaleData(
      original,
      edited,
      nested,
      Object.keys(original).length > 0 ? originalIsNested : diskIsNested,
      file.status === 'ok' ? keysOnDisk : new Set()
    );
    fs.writeFileSync(filePath, JSON.stringify(outputData, null, indent) + '\n', 'utf-8');
    updatedFiles.push(filePath);
  }

  // Locale files that could not be read still exist, so generated code keeps importing them.
  const generatedLanguages = Array.from(
    new Set([...languages, ...invalidLanguages.filter(isValidLanguageCode)])
  );

  // 4. Extract sorted unique non-empty keys
  const keys = Array.from(
    new Set(records.map(r => r.key?.trim()).filter((k): k is string => Boolean(k)))
  );

  // 5. Auto-sync translations.d.ts (always generate or update)
  const dtsPath = path.join(resolvedDir, 'translations.d.ts');
  const dtsContent = generateTranslationsDts(keys, generatedLanguages);
  fs.writeFileSync(dtsPath, dtsContent, 'utf-8');
  updatedFiles.push(dtsPath);

  // 6. Auto-sync i18n.ts only when JSON Link owns the file (marker or legacy fingerprint)
  const i18nPath = path.join(resolvedDir, 'i18n.ts');
  if (fs.existsSync(i18nPath)) {
    try {
      const existing = fs.readFileSync(i18nPath, 'utf-8');
      if (isJsonLinkGeneratedI18n(existing)) {
        const i18nContent = generateI18nTs(generatedLanguages);
        fs.writeFileSync(i18nPath, i18nContent, 'utf-8');
        updatedFiles.push(i18nPath);
      }
    } catch {
      // Leave a custom loader untouched if it cannot be read
    }
  }

  return { updatedFiles, skippedFiles };
}
