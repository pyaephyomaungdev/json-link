import { TranslationItem } from '@/types';

export interface KeyCollisionEntry {
  pointer: string;
  value: string;
  fileName?: string;
}

export interface KeyCollisionWarning {
  key: string;
  lang: string;
  fileName?: string;
  entries: KeyCollisionEntry[];
  kept: KeyCollisionEntry;
}

export interface ParsedJsonResult {
  data: { [langCode: string]: Record<string, string> };
  collisions: KeyCollisionWarning[];
  sourcesByLang: { [langCode: string]: Record<string, KeyCollisionEntry[]> };
}

function escapeJsonPointerSegment(segment: string): string {
  return segment.replace(/~/g, '~0').replace(/\//g, '~1');
}

/**
 * Flattens a nested JavaScript object into dot notation while tracking
 * exact RFC 6901 JSON Pointer source paths and detecting key collisions.
 */
export function flattenObjectWithCollisions(
  obj: Record<string, any>,
  options: { prefix?: string; pointerPrefix?: string } = {}
): {
  flat: Record<string, string>;
  sources: Record<string, KeyCollisionEntry[]>;
  collisions: KeyCollisionWarning[];
} {
  const flat: Record<string, string> = {};
  const sources: Record<string, KeyCollisionEntry[]> = {};

  function walk(currentObj: Record<string, any>, prefix: string, pointerPrefix: string): void {
    for (const [key, value] of Object.entries(currentObj)) {
      const newKey = prefix ? `${prefix}.${key}` : key;
      const pointer = `${pointerPrefix}/${escapeJsonPointerSegment(key)}`;

      if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        walk(value, newKey, pointer);
      } else {
        let stringValue: string;
        if (Array.isArray(value)) {
          stringValue = JSON.stringify(value);
        } else if (value !== undefined && value !== null) {
          stringValue = String(value);
        } else {
          stringValue = '';
        }

        flat[newKey] = stringValue;
        if (!sources[newKey]) {
          sources[newKey] = [];
        }
        sources[newKey].push({ pointer, value: stringValue });
      }
    }
  }

  walk(obj, options.prefix ?? '', options.pointerPrefix ?? '');

  const collisions: KeyCollisionWarning[] = [];
  for (const [key, entries] of Object.entries(sources)) {
    if (new Set(entries.map(e => e.pointer)).size > 1) {
      collisions.push({
        key,
        lang: '',
        entries,
        kept: entries[entries.length - 1],
      });
    }
  }

  return { flat, sources, collisions };
}

/**
 * Flattens a nested JavaScript object into dot notation.
 * e.g. { auth: { signin: { title: "Hello" } } } => { "auth.signin.title": "Hello" }
 */
export function flattenObject(obj: Record<string, any>, prefix = ''): Record<string, string> {
  return flattenObjectWithCollisions(obj, { prefix }).flat;
}

export interface NestedKeyConflict {
  parentKey: string;
  childKeys: string[];
}

/**
 * Detects prefix/leaf key collisions that cannot both be represented in a nested object
 * (e.g. both "checkout" and "checkout.title" exist in the same workspace).
 */
export function detectNestedKeyConflicts(keys: string[]): NestedKeyConflict[] {
  const validKeys = new Set<string>();
  for (const key of keys) {
    const segments = key.split('.');
    if (segments.some(s => s === '__proto__' || s === 'constructor' || s === 'prototype')) {
      continue;
    }
    validKeys.add(key);
  }

  const conflictMap = new Map<string, Set<string>>();
  for (const key of validKeys) {
    if (!key.includes('.')) continue;
    const segments = key.split('.');
    for (let i = 1; i < segments.length; i++) {
      const prefix = segments.slice(0, i).join('.');
      if (validKeys.has(prefix)) {
        let children = conflictMap.get(prefix);
        if (!children) {
          children = new Set<string>();
          conflictMap.set(prefix, children);
        }
        children.add(key);
      }
    }
  }

  return Array.from(conflictMap.entries()).map(([parentKey, childSet]) => ({
    parentKey,
    childKeys: Array.from(childSet),
  }));
}

/**
 * Unflattens a dot-notation object back into nested structure.
 * e.g. { "auth.signin.title": "Hello" } => { auth: { signin: { title: "Hello" } } }
 */
export function unflattenObject(flatObj: Record<string, string>): Record<string, any> {
  const result: Record<string, any> = {};

  for (const [flatKey, value] of Object.entries(flatObj)) {
    const keys = flatKey.split('.');

    // Guard against Prototype Pollution (CWE-1321): Skip any path segment that targets object prototype
    if (keys.some(k => k === '__proto__' || k === 'constructor' || k === 'prototype')) {
      continue;
    }

    let current = result;

    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (i === keys.length - 1) {
        if (current[k] && typeof current[k] === 'object' && !Array.isArray(current[k])) {
          // Preserve existing nested subtree instead of overwriting with a leaf string
          continue;
        }
        current[k] = value;
      } else {
        if (!current[k] || typeof current[k] !== 'object' || Array.isArray(current[k])) {
          current[k] = {};
        }
        current = current[k];
      }
    }
  }

  return result;
}

/**
 * Infer language code from a filename or relative path.
 * Understands Android `values[-xx]` folders and iOS `xx.lproj` directories.
 */
export function inferLanguageFromFilename(filename: string): string {
  const normalized = filename.replace(/\\/g, '/');
  const parts = normalized.split('/');
  const filePart = parts[parts.length - 1] || filename;
  const baseName = filePart.replace(/\.[^/.]+$/, '').toLowerCase();

  for (const part of parts) {
    const lprojMatch = part.match(/^([a-z]{2,3}(?:[-_][a-zA-Z0-9]{2,4})?)\.lproj$/i);
    if (lprojMatch) {
      return lprojMatch[1].toLowerCase().replace('_', '-');
    }
  }

  for (const part of parts) {
    const androidMatch = part.match(/^values-([a-z]{2,3}(?:[-_][a-zA-Z0-9]{2,4})?)$/i);
    if (androidMatch) {
      return androidMatch[1].toLowerCase().replace('_', '-');
    }
  }

  if (
    parts.some(part => part.toLowerCase() === 'values') &&
    /^(strings|localizable)$/i.test(baseName)
  ) {
    return 'en';
  }

  // Specific known language aliases
  if (baseName.includes('burmese') || baseName === 'my' || baseName.endsWith('_my') || baseName.endsWith('-my')) return 'my';
  if (baseName.includes('english') || baseName === 'en' || baseName.endsWith('_en') || baseName.endsWith('-en')) return 'en';
  if (baseName.includes('thai') || baseName === 'th' || baseName.endsWith('_th') || baseName.endsWith('-th')) return 'th';
  if (baseName.includes('japan') || baseName === 'ja' || baseName.endsWith('_ja') || baseName.endsWith('-ja')) return 'ja';
  if (baseName.includes('chinese') || baseName === 'zh' || baseName.endsWith('_zh') || baseName.endsWith('-zh')) return 'zh';

  // Common language code patterns: e.g. "en", "my", "zh-CN", "pt-BR"
  const match = baseName.match(/(?:^|[-_])([a-z]{2}(?:[-_][a-z]{2})?)$/i);
  if (match) {
    return match[1].toLowerCase().replace('_', '-');
  }

  if (/^(strings|localizable)$/i.test(baseName)) {
    return 'en';
  }

  return baseName;
}

export function localePathFromFile(file: Pick<File, 'name'> & { webkitRelativePath?: string }): string {
  const relative = file.webkitRelativePath;
  if (typeof relative === 'string' && relative.trim()) {
    return relative;
  }
  return file.name;
}

export function translationItemsToLangMap(
  items: TranslationItem[],
  languages: string[]
): { [langCode: string]: Record<string, string> } {
  const result: { [langCode: string]: Record<string, string> } = {};
  for (const lang of languages) {
    result[lang] = {};
    for (const item of items) {
      result[lang][item.key] = item[lang] || '';
    }
  }
  return result;
}

const LOOKS_LIKE_LANG = /^[a-z]{2,3}(?:-[a-z0-9]{2,4})?$/i;

/**
 * If a single-language parse used a generic filename (`strings.xml`), remap it to a path hint.
 */
export function applyLanguageHint(
  langData: { [langCode: string]: Record<string, string> },
  hint?: string | null
): { [langCode: string]: Record<string, string> } {
  if (!hint) return langData;
  const langs = Object.keys(langData);
  if (langs.length !== 1) return langData;
  const current = langs[0];
  if (current.toLowerCase() === hint.toLowerCase()) return langData;
  if (LOOKS_LIKE_LANG.test(current)) return langData;
  return { [hint]: langData[current] };
}

export function parseJsonFileWithReport(
  content: string,
  filename: string
): ParsedJsonResult {
  const parsed = JSON.parse(content);
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Invalid JSON structure: Root must be an object.');
  }

  const keys = Object.keys(parsed);

  // Check if it's a .jsonlink project export file
  if (parsed.format === 'jsonlink' && Array.isArray(parsed.items)) {
    const data: { [langCode: string]: Record<string, string> } = {};
    const langs: string[] = Array.isArray(parsed.languages) ? parsed.languages : ['en', 'my'];
    for (const lang of langs) {
      data[lang] = {};
      for (const item of parsed.items) {
        if (item && item.key) {
          data[lang][item.key] = item[lang] || '';
        }
      }
    }
    return { data, collisions: [], sourcesByLang: {} };
  }

  // Check if root keys are language codes like "en", "my", "fr", "es", "zh", "ja", "th"
  const potentialLangCodes = keys.filter(k => /^[a-z]{2}(-[A-Z]{2})?$/i.test(k));
  const isMultiLangRoot =
    potentialLangCodes.length >= 2 &&
    potentialLangCodes.length === keys.length &&
    keys.every(k => typeof parsed[k] === 'object' && parsed[k] !== null && !Array.isArray(parsed[k]));

  const data: { [langCode: string]: Record<string, string> } = {};
  const sourcesByLang: { [langCode: string]: Record<string, KeyCollisionEntry[]> } = {};
  const collisions: KeyCollisionWarning[] = [];

  const recordFlattened = (langCode: string, obj: Record<string, any>, pointerPrefix: string) => {
    const { flat, sources, collisions: rawCollisions } = flattenObjectWithCollisions(obj, {
      pointerPrefix,
    });
    data[langCode] = flat;

    const annotatedSources: Record<string, KeyCollisionEntry[]> = {};
    for (const [k, entries] of Object.entries(sources)) {
      annotatedSources[k] = entries.map(e => ({ ...e, fileName: filename }));
    }
    sourcesByLang[langCode] = annotatedSources;

    for (const c of rawCollisions) {
      const annotatedEntries = c.entries.map(e => ({ ...e, fileName: filename }));
      collisions.push({
        key: c.key,
        lang: langCode,
        fileName: filename,
        entries: annotatedEntries,
        kept: annotatedEntries[annotatedEntries.length - 1],
      });
    }
  };

  if (isMultiLangRoot) {
    // Multi language root
    for (const lang of keys) {
      if (typeof parsed[lang] === 'object' && parsed[lang] !== null) {
        recordFlattened(lang.toLowerCase(), parsed[lang], `/${escapeJsonPointerSegment(lang)}`);
      }
    }
  } else if (
    keys.length === 1 &&
    /^[a-z]{2}(-[A-Z]{2})?$/i.test(keys[0]) &&
    typeof parsed[keys[0]] === 'object' &&
    parsed[keys[0]] !== null &&
    !Array.isArray(parsed[keys[0]])
  ) {
    // Single language root (e.g. { "en": { "hello": "world" } })
    const singleLang = keys[0].toLowerCase();
    recordFlattened(singleLang, parsed[keys[0]], `/${escapeJsonPointerSegment(keys[0])}`);
  } else {
    // Single language file
    const inferredLang = inferLanguageFromFilename(filename);
    recordFlattened(inferredLang, parsed, '');
  }

  return { data, collisions, sourcesByLang };
}

/**
 * Aggregates key collisions across one or more parsed JSON files for the same language.
 * Distinct JSON Pointer paths collapsing to the same flattened key are reported,
 * while identical pointers across separate files (normal overrides) are not flagged.
 */
export function collectKeyCollisions(
  files: Array<{
    name: string;
    sourcesByLang?: Record<string, Record<string, KeyCollisionEntry[]>>;
  }>
): KeyCollisionWarning[] {
  const byLangAndKey = new Map<string, { lang: string; key: string; entries: KeyCollisionEntry[] }>();

  for (const file of files) {
    if (!file.sourcesByLang) continue;
    for (const [lang, keyMap] of Object.entries(file.sourcesByLang)) {
      for (const [key, entries] of Object.entries(keyMap)) {
        const mapKey = `${lang}\0${key}`;
        let bucket = byLangAndKey.get(mapKey);
        if (!bucket) {
          bucket = { lang, key, entries: [] };
          byLangAndKey.set(mapKey, bucket);
        }
        for (const entry of entries) {
          bucket.entries.push({
            ...entry,
            fileName: entry.fileName ?? file.name,
          });
        }
      }
    }
  }

  const warnings: KeyCollisionWarning[] = [];
  for (const { lang, key, entries } of byLangAndKey.values()) {
    if (new Set(entries.map(e => e.pointer)).size > 1) {
      const distinctFiles = new Set(entries.map(e => e.fileName).filter(Boolean));
      warnings.push({
        key,
        lang,
        fileName: distinctFiles.size === 1 ? Array.from(distinctFiles)[0] : undefined,
        entries,
        kept: entries[entries.length - 1],
      });
    }
  }

  return warnings;
}

/**
 * Parses a JSON string which might be:
 * 1. Single language flat or nested { "key": "value" }
 * 2. Multi-language root object { "en": { ... }, "my": { ... } }
 */
export function parseJsonFile(
  content: string,
  filename: string
): { [langCode: string]: Record<string, string> } {
  return parseJsonFileWithReport(content, filename).data;
}

/**
 * Merges new language records into the existing translation item list.
 */
export function mergeTranslations(
  existingItems: TranslationItem[],
  existingLangs: string[],
  newLangData: { [langCode: string]: Record<string, string> }
): { items: TranslationItem[]; languages: string[] } {
  const langSet = new Set<string>(existingLangs);
  const itemMap = new Map<string, TranslationItem>();

  // Index existing items by key
  for (const item of existingItems) {
    itemMap.set(item.key, { ...item });
  }

  // Merge new languages
  for (const [lang, dict] of Object.entries(newLangData)) {
    langSet.add(lang);

    for (const [key, val] of Object.entries(dict)) {
      if (!itemMap.has(key)) {
        const newItem: TranslationItem = { key };
        // fill other languages with empty string
        for (const existingLang of langSet) {
          newItem[existingLang] = '';
        }
        newItem[lang] = val;
        itemMap.set(key, newItem);
      } else {
        const item = itemMap.get(key)!;
        item[lang] = val;
      }
    }
  }

  const allLangs = Array.from(langSet);
  // Ensure every item has all language fields initialized
  const mergedItems: TranslationItem[] = [];
  for (const item of itemMap.values()) {
    for (const lang of allLangs) {
      if (item[lang] === undefined) {
        item[lang] = '';
      }
    }
    mergedItems.push(item);
  }

  return {
    items: mergedItems,
    languages: allLangs,
  };
}

type BatchRow = TranslationItem & { __sourceKey?: string };

/**
 * Apply a subset of edited rows onto the full catalog, matching by original key
 * so multi-cell paste can rename keys without dropping the row.
 */
export function mergeItemSubset(
  existingItems: TranslationItem[],
  updatedSubset: TranslationItem[]
): TranslationItem[] {
  const updatedMap = new Map<string, TranslationItem>();
  for (const row of updatedSubset) {
    const sourceKey = (row as BatchRow).__sourceKey ?? row.key;
    const { __sourceKey: _drop, ...clean } = row as BatchRow;
    updatedMap.set(sourceKey, clean);
  }

  const next = existingItems.map(item => updatedMap.get(item.key) ?? item);
  const seen = new Set<string>();
  return next.map(item => {
    if (!seen.has(item.key)) {
      seen.add(item.key);
      return item;
    }
    let n = 1;
    let candidate = `${item.key}_${n}`;
    while (seen.has(candidate)) {
      n += 1;
      candidate = `${item.key}_${n}`;
    }
    seen.add(candidate);
    return { ...item, key: candidate };
  });
}

/**
 * Parses Excel (.xlsx, .xls) or CSV files into TranslationItem[]
 */
export async function parseSpreadsheet(data: ArrayBuffer): Promise<{ items: TranslationItem[]; languages: string[] }> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(data, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Spreadsheet has no sheets.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const jsonData = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { header: 1 });

  if (jsonData.length < 2) {
    throw new Error('Spreadsheet must contain at least a header row and one data row.');
  }

  const headerRow = (jsonData[0] as string[]).map(h => String(h || '').trim());
  if (headerRow.length === 0) {
    throw new Error('Invalid or empty header row in spreadsheet.');
  }

  // Identify Key column index
  let keyColIndex = headerRow.findIndex(h => /^(key|translation_key|id|name)$/i.test(h));
  if (keyColIndex === -1) {
    // Default to the first column if no column named "key" is found
    keyColIndex = 0;
  }

  // Identify Description / Context column index
  const descColIndex = headerRow.findIndex(
    (h, idx) => idx !== keyColIndex && /^(description|context|comment|developer_comment)$/i.test(h)
  );

  const languages: string[] = [];
  const langIndices: { lang: string; colIdx: number }[] = [];

  for (let c = 0; c < headerRow.length; c++) {
    if (c === keyColIndex || c === descColIndex) continue;
    const colName = headerRow[c];
    if (colName) {
      const cleanLang = colName.toLowerCase().replace(/[^a-z0-9_-]/g, '');
      languages.push(cleanLang);
      langIndices.push({ lang: cleanLang, colIdx: c });
    }
  }

  if (languages.length === 0) {
    languages.push('en');
    langIndices.push({ lang: 'en', colIdx: 1 });
  }

  const items: TranslationItem[] = [];

  for (let r = 1; r < jsonData.length; r++) {
    const row = jsonData[r] as any[];
    if (!row || row.length === 0) continue;

    const key = String(row[keyColIndex] ?? '').trim();
    if (!key) continue; // Skip empty keys

    const item: TranslationItem = { key };
    for (const { lang, colIdx } of langIndices) {
      item[lang] = String(row[colIdx] ?? '').trim();
    }
    if (descColIndex !== -1 && row[descColIndex] !== undefined && row[descColIndex] !== null) {
      const desc = String(row[descColIndex]).trim();
      if (desc) {
        item.description = desc;
      }
    }

    items.push(item);
  }

  return { items, languages };
}

/**
 * Parses Android strings.xml content into { [langCode]: { key: value } }
 * Matches <string name="key">value</string>
 */
export function parseAndroidXml(
  content: string,
  filename: string
): { [langCode: string]: Record<string, string> } {
  const result: Record<string, string> = {};
  // Match <string ... name="key" ...>value</string> supporting any attribute ordering and extra attributes
  const regex = /<string\s+[^>]*?name="([^"]+)"[^>]*>([\s\S]*?)<\/string>/gi;
  let match;
  while ((match = regex.exec(content)) !== null) {
    const key = match[1].trim();
    const entityMap: Record<string, string> = {
      '&lt;': '<',
      '&gt;': '>',
      '&amp;': '&',
      '&quot;': '"',
      '&apos;': "'",
    };
    let val = match[2]
      .replace(/&(?:lt|gt|amp|quot|apos);/g, m => entityMap[m] || m)
      .replace(/\\(['"\\n\\])/g, (_, ch) => (ch === 'n' ? '\n' : ch));
    result[key] = val;
  }

  const lang = inferLanguageFromFilename(filename);
  return { [lang]: result };
}

/**
 * Parses iOS Localizable.strings content into { [langCode]: { key: value } }
 * Matches "key" = "value";
 */
function unescapeQuotedString(s: string): string {
  return s.replace(/\\([\\"nt])/g, (_, ch: string) => {
    if (ch === 'n') return '\n';
    if (ch === 't') return '\t';
    return ch;
  });
}

export function parseIosStrings(
  content: string,
  filename: string
): { [langCode: string]: Record<string, string> } {
  const result: Record<string, string> = {};
  // Strip block comments /* ... */ and full-line comments // ... without stripping // from URLs inside strings
  const cleanContent = content
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

  const regex = /"([^"\\]*(?:\\.[^"\\]*)*)"\s*=\s*"([^"\\]*(?:\\.[^"\\]*)*)"\s*;/g;
  let match;
  while ((match = regex.exec(cleanContent)) !== null) {
    const key = unescapeQuotedString(match[1]);
    const val = unescapeQuotedString(match[2]);
    result[key] = val;
  }

  const lang = inferLanguageFromFilename(filename);
  return { [lang]: result };
}

/**
 * Parses simple or indented YAML key-value pairs while tracking RFC 6901 pointer paths
 * and detecting flattened-key collisions (e.g. nested `checkout.title` vs literal `checkout.title`).
 */
export function parseYamlFileWithReport(
  content: string,
  filename: string
): ParsedJsonResult {
  const lines = content.split('\n');
  const flat: Record<string, string> = {};
  const rawSources: Record<string, KeyCollisionEntry[]> = {};
  const stack: { indent: number; key: string }[] = [];
  let multilineSegments: string[] | null = null;
  let multilineIndent = 0;
  const multilineLines: string[] = [];

  const recordEntry = (segments: string[], value: string) => {
    const fullKey = segments.join('.');
    const pointer = '/' + segments.map(escapeJsonPointerSegment).join('/');
    flat[fullKey] = value;
    if (!rawSources[fullKey]) {
      rawSources[fullKey] = [];
    }
    rawSources[fullKey].push({ pointer, value, fileName: filename });
  };

  for (const rawLine of lines) {
    // Check if we are collecting multiline scalar
    if (multilineSegments !== null) {
      const lineIndent = rawLine.search(/\S/);
      if (lineIndent > multilineIndent) {
        multilineLines.push(rawLine.trim());
        continue;
      } else if (!rawLine.trim()) {
        multilineLines.push('');
        continue;
      } else {
        recordEntry(multilineSegments, multilineLines.join('\n').trimEnd());
        multilineSegments = null;
        multilineLines.length = 0;
      }
    }

    // skip comments and empty lines
    if (/^\s*#/.test(rawLine) || !rawLine.trim()) continue;

    const indent = rawLine.search(/\S/);
    const trimmed = rawLine.trim();

    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;

    const keyPart = trimmed.slice(0, colonIdx).trim().replace(/^['"]|['"]$/g, '');
    let valPart = trimmed.slice(colonIdx + 1).trim();

    // pop stack
    while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
      stack.pop();
    }

    if (/^(\||>)[-+]?$/.test(valPart)) {
      // It's a multiline block scalar (e.g. |- or >)
      multilineSegments = [...stack.map(s => s.key), keyPart];
      multilineIndent = indent;
      multilineLines.length = 0;
    } else if (valPart === '') {
      // It's a parent key
      stack.push({ indent, key: keyPart });
    } else {
      // Strip quotes
      if (
        (valPart.startsWith('"') && valPart.endsWith('"')) ||
        (valPart.startsWith("'") && valPart.endsWith("'"))
      ) {
        valPart = valPart.slice(1, -1);
      }
      recordEntry([...stack.map(s => s.key), keyPart], valPart);
    }
  }

  if (multilineSegments !== null) {
    recordEntry(multilineSegments, multilineLines.join('\n').trimEnd());
  }

  let targetLang = inferLanguageFromFilename(filename);
  let finalFlat: Record<string, string> = flat;
  let finalSources: Record<string, KeyCollisionEntry[]> = rawSources;

  // Check if all keys start with a single top-level lang code (e.g. en.auth.login)
  const allKeys = Object.keys(flat);
  if (allKeys.length > 0) {
    const firstSegment = allKeys[0].split('.')[0];
    if (
      /^[a-z]{2}(-[a-z]{2})?$/i.test(firstSegment) &&
      allKeys.every(k => k.startsWith(firstSegment + '.'))
    ) {
      const stripped: Record<string, string> = {};
      const strippedSources: Record<string, KeyCollisionEntry[]> = {};
      const prefixLen = firstSegment.length + 1;
      for (const k of allKeys) {
        const shortKey = k.slice(prefixLen);
        stripped[shortKey] = flat[k];
        if (rawSources[k]) {
          strippedSources[shortKey] = rawSources[k];
        }
      }
      targetLang = firstSegment.toLowerCase();
      finalFlat = stripped;
      finalSources = strippedSources;
    }
  }

  const collisions: KeyCollisionWarning[] = [];
  for (const [key, entries] of Object.entries(finalSources)) {
    if (new Set(entries.map(e => e.pointer)).size > 1) {
      collisions.push({
        key,
        lang: targetLang,
        fileName: filename,
        entries,
        kept: entries[entries.length - 1],
      });
    }
  }

  return {
    data: { [targetLang]: finalFlat },
    collisions,
    sourcesByLang: { [targetLang]: finalSources },
  };
}

/**
 * Parses simple or indented YAML key-value pairs into { [langCode]: { key: value } }
 */
export function parseYamlFile(
  content: string,
  filename: string
): { [langCode: string]: Record<string, string> } {
  return parseYamlFileWithReport(content, filename).data;
}

/**
 * Parses Flutter ARB (.arb) content into { items: TranslationItem[]; languages: string[] }
 * ARB files have format:
 * {
 *   "@@locale": "en",
 *   "appName": "App Title",
 *   "@appName": {
 *     "description": "The title of the application"
 *   }
 * }
 */
export function parseArbFile(
  content: string,
  filename: string
): { items: TranslationItem[]; languages: string[] } {
  const parsed = JSON.parse(content);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Invalid ARB structure: Root must be a JSON object.');
  }

  // 1. Determine language
  let lang = '';
  if (typeof parsed['@@locale'] === 'string' && parsed['@@locale'].trim()) {
    lang = parsed['@@locale'].trim();
  } else if (typeof parsed['@locale'] === 'string' && parsed['@locale'].trim()) {
    lang = parsed['@locale'].trim();
  } else {
    lang = inferLanguageFromFilename(filename);
  }

  // Normalize language (e.g. en_US -> en-US)
  lang = lang.replace('_', '-');

  const descriptions: Record<string, string> = {};

  // First pass: collect descriptions and metadata
  for (const [key, value] of Object.entries(parsed)) {
    if (key.startsWith('@@')) {
      continue; // Global ARB attribute
    }
    if (key.startsWith('@')) {
      const targetKey = key.slice(1);
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        if (typeof (value as any).description === 'string') {
          descriptions[targetKey] = (value as any).description.trim();
        }
      }
    }
  }

  // Second pass: collect translation keys
  const items: TranslationItem[] = [];
  for (const [key, value] of Object.entries(parsed)) {
    if (key.startsWith('@')) {
      continue; // Skip metadata keys
    }
    const item: TranslationItem = {
      key,
      [lang]: typeof value === 'string' ? value : String(value ?? ''),
    };
    if (descriptions[key]) {
      item.description = descriptions[key];
    }
    items.push(item);
  }

  return { items, languages: [lang] };
}

/**
 * Parses XLIFF (XML Localization Interchange File Format, 1.2 and 2.0) content.
 * Extracts translation units with key, source, and target.
 */
export function parseXliffFile(
  content: string,
  filename: string
): { [langCode: string]: Record<string, string> } {
  const result: Record<string, string> = {};

  // Infer target language from file attributes or filename
  let targetLang = '';
  const langMatch =
    content.match(/target-language=["']([^"']+)["']/i) ||
    content.match(/trgLang=["']([^"']+)["']/i);
  if (langMatch) {
    targetLang = langMatch[1].toLowerCase().replace('_', '-');
  } else {
    targetLang = inferLanguageFromFilename(filename);
  }

  const entityMap: Record<string, string> = {
    '&lt;': '<',
    '&gt;': '>',
    '&amp;': '&',
    '&quot;': '"',
    '&apos;': "'",
  };
  const decodeXml = (s: string) =>
    s.replace(/&(?:lt|gt|amp|quot|apos);/g, m => entityMap[m] || m);

  // 1. Support XLIFF 1.2: <trans-unit id="key"> ... <target>text</target> ... </trans-unit>
  const transUnitRegex = /<trans-unit\s+[^>]*?id=["']([^"']+)["'][^>]*>([\s\S]*?)<\/trans-unit>/gi;
  let match;
  let foundUnits = false;

  while ((match = transUnitRegex.exec(content)) !== null) {
    foundUnits = true;
    const key = match[1].trim();
    const unitBody = match[2];

    const targetMatch = unitBody.match(/<target[^>]*>([\s\S]*?)<\/target>/i);
    const sourceMatch = unitBody.match(/<source[^>]*>([\s\S]*?)<\/source>/i);

    const val = targetMatch ? targetMatch[1] : sourceMatch ? sourceMatch[1] : '';
    result[key] = decodeXml(val.trim());
  }

  // 2. Support XLIFF 2.0: <unit id="key"> ... <segment> ... <target>text</target> </segment> </unit>
  if (!foundUnits) {
    const unit2Regex = /<unit\s+[^>]*?id=["']([^"']+)["'][^>]*>([\s\S]*?)<\/unit>/gi;
    while ((match = unit2Regex.exec(content)) !== null) {
      const key = match[1].trim();
      const unitBody = match[2];

      const targetMatch = unitBody.match(/<target[^>]*>([\s\S]*?)<\/target>/i);
      const sourceMatch = unitBody.match(/<source[^>]*>([\s\S]*?)<\/source>/i);

      const val = targetMatch ? targetMatch[1] : sourceMatch ? sourceMatch[1] : '';
      result[key] = decodeXml(val.trim());
    }
  }

  return { [targetLang]: result };
}

/**
 * Parses GNU gettext (.po / .pot) translation file content into { [langCode]: { key: value } }.
 * Robustly parses multi-line strings, escaped quotes, and msgid / msgstr pairs.
 */
export function parsePoFile(
  content: string,
  filename: string
): { [langCode: string]: Record<string, string> } {
  const result: Record<string, string> = {};

  // Infer target language from header or filename
  let targetLang = "";
  const langHeaderMatch = content.match(/"Language:\\s*([a-zA-Z0-9_-]+)/i);
  if (langHeaderMatch) {
    targetLang = langHeaderMatch[1].toLowerCase().replace("_", "-");
  } else {
    targetLang = inferLanguageFromFilename(filename);
  }

  const lines = content.split(/\r?\n/);
  let currentKey = "";
  let currentVal = "";
  let mode: "none" | "msgid" | "msgstr" = "none";
  let pendingKeyRef = "";
  let isKeyFromRef = false;

  const unescapePo = (s: string) => unescapeQuotedString(s);

  const flush = () => {
    if (currentKey && currentKey.trim()) {
      result[currentKey] = currentVal;
    }
    currentKey = "";
    currentVal = "";
    isKeyFromRef = false;
    mode = "none";
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }

    if (trimmed.startsWith("#")) {
      if (trimmed.startsWith("#:")) {
        const ref = trimmed.slice(2).trim();
        if (ref) {
          pendingKeyRef = ref;
        }
      }
      continue;
    }

    if (trimmed.startsWith("msgid ")) {
      flush();
      mode = "msgid";
      const m = trimmed.match(/^msgid\s+"(.*)"$/);
      if (m) {
        const rawMsgid = unescapePo(m[1]);
        isKeyFromRef = Boolean(pendingKeyRef);
        currentKey = pendingKeyRef || rawMsgid;
        pendingKeyRef = "";
      }
    } else if (trimmed.startsWith("msgstr ")) {
      mode = "msgstr";
      const m = trimmed.match(/^msgstr\s+"(.*)"$/);
      if (m) {
        currentVal = unescapePo(m[1]);
      }
    } else if (trimmed.startsWith("\"") && trimmed.endsWith("\"")) {
      const valStr = unescapePo(trimmed.slice(1, -1));
      if (mode === "msgid") {
        if (!isKeyFromRef) {
          currentKey += valStr;
        }
      } else if (mode === "msgstr") {
        currentVal += valStr;
      }
    }
  }
  flush();

  return { [targetLang]: result };
}
