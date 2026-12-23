import fs from 'node:fs';
import path from 'node:path';
export { isZawgyi, zawgyiToUnicode, unicodeToZawgyi } from './myanmarFont.js';
import { generateAndroidResources } from './androidXml.js';
import { isZawgyi } from './myanmarFont.js';
import { parsePlaceholders } from './placeholders.js';

export const extractVariables = parsePlaceholders;

export function validateVariables(
  sourceText: string,
  targetText: string
): {
  isValid: boolean;
  sourceVariables: string[];
  targetVariables: string[];
  missingVariables: string[];
  extraVariables: string[];
} {
  if (!sourceText?.trim() || !targetText?.trim()) {
    return {
      isValid: true,
      sourceVariables: extractVariables(sourceText),
      targetVariables: extractVariables(targetText),
      missingVariables: [],
      extraVariables: [],
    };
  }

  const sourceVariables = extractVariables(sourceText);
  const targetVariables = extractVariables(targetText);

  const missingVariables = sourceVariables.filter(v => !targetVariables.includes(v));
  const extraVariables = targetVariables.filter(v => !sourceVariables.includes(v));
  return {
    isValid: missingVariables.length === 0,
    sourceVariables,
    targetVariables,
    missingVariables,
    extraVariables,
  };
}

export interface TranslationItem {
  key: string;
  description?: string;
  status?: 'draft' | 'needs-review' | 'approved';
  maxLength?: number;
  contextUrl?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [lang: string]: any;
}

export interface LintIssue {
  id: string;
  key: string;
  lang?: string;
  category: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  details?: string;
}

const SCAN_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.svelte', '.dart']);
const SCAN_SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'build', '.next', 'coverage']);

/**
 * Recursively scans source files for static t('key'), i18n.t("key"), $t('key'), or translate('key') calls.
 */
export function scanSourceKeys(srcDir: string): string[] {
  const keys = new Set<string>();
  if (!srcDir || !fs.existsSync(srcDir)) return [];

  const keyCallRegex = /(?:^|[^a-zA-Z0-9_$])(?:i18n\.t|\$t|translate|t)\(\s*(['"])([a-zA-Z0-9_.-]+)\1\s*[,)]/g;

  const walk = (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!SCAN_SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name));
        continue;
      }
      if (!entry.isFile()) continue;
      if (!SCAN_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;
      try {
        const content = fs.readFileSync(path.join(dir, entry.name), 'utf8');
        let match: RegExpExecArray | null;
        keyCallRegex.lastIndex = 0;
        while ((match = keyCallRegex.exec(content)) !== null) {
          if (match[2]) keys.add(match[2]);
        }
      } catch {
        // Ignore unreadable files
      }
    }
  };

  walk(srcDir);
  return Array.from(keys);
}

/** Tool arguments come from an AI client, so cells may be null, numbers or arrays. */
function toText(value: unknown): string {
  if (value === undefined || value === null) return '';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** Flattens nested locale JSON into dotted keys. Arrays become JSON text. */
export function flattenObject(obj: Record<string, any>, prefix = ''): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(result, flattenObject(value, fullKey));
    } else {
      result[fullKey] = toText(value);
    }
  }
  return result;
}

export function lintTranslations(
  items: TranslationItem[],
  languages: string[],
  sourceLang = 'en',
  options?: { ignoreExtraVariables?: boolean; usedKeys?: string[] }
): { totalIssues: number; errors: number; warnings: number; issues: LintIssue[] } {
  const issues: LintIssue[] = [];
  const effectiveSource = languages.includes(sourceLang) ? sourceLang : languages[0] || 'en';

  for (const item of items) {
    // 1. Whitespace in key
    if (item.key !== item.key.trim()) {
      issues.push({
        id: `key-ws-${item.key}`,
        key: item.key,
        category: 'whitespace',
        severity: 'error',
        message: 'Translation key contains leading or trailing whitespace',
        details: `"${item.key}"`,
      });
    }

    const sourceVal = toText(item[effectiveSource]);

    for (const lang of languages) {
      const val = toText(item[lang]);

      // 2. Missing
      if (val.trim() === '') {
        issues.push({
          id: `missing-${item.key}-${lang}`,
          key: item.key,
          lang,
          category: 'missing',
          severity: 'warning',
          message: `Missing translation in ${lang.toUpperCase()}`,
        });
        continue;
      }

      // 3. Whitespace in value
      if (val !== val.trim()) {
        issues.push({
          id: `val-ws-${item.key}-${lang}`,
          key: item.key,
          lang,
          category: 'whitespace',
          severity: 'warning',
          message: `Translation in ${lang.toUpperCase()} has leading or trailing whitespace`,
          details: `"${val}"`,
        });
      }

      // 4. Zawgyi encoding detection
      if (isZawgyi(val)) {
        issues.push({
          id: `zawgyi-${item.key}-${lang}`,
          key: item.key,
          lang,
          category: 'encoding',
          severity: 'error',
          message: `Zawgyi font encoding detected in ${lang.toUpperCase()}. Standard Myanmar Unicode required.`,
          details: `"${val}"`,
        });
      }

      // 5. Variable mismatch
      if (lang !== effectiveSource && sourceVal) {
        const vCheck = validateVariables(sourceVal, val);
        if (!vCheck.isValid) {
          issues.push({
            id: `var-mismatch-${item.key}-${lang}`,
            key: item.key,
            lang,
            category: 'variable-mismatch',
            severity: 'error',
            message: `Missing variable(s) from source ${effectiveSource.toUpperCase()}: ${vCheck.missingVariables.join(', ')}`,
            details: `Source: "${sourceVal}" | Target: "${val}"`,
          });
        }
        if (!options?.ignoreExtraVariables && vCheck.extraVariables.length > 0) {
          issues.push({
            id: `var-extra-${item.key}-${lang}`,
            key: item.key,
            lang,
            category: 'variable-mismatch',
            severity: 'warning',
            message: `Extra variable(s) not in source ${effectiveSource.toUpperCase()}: ${vCheck.extraVariables.join(', ')}`,
            details: `Source: "${sourceVal}" | Target: "${val}"`,
          });
        }
      }

      // 6. Per-key character limit (maxLength)
      if (typeof item.maxLength === 'number' && item.maxLength > 0 && val.length > item.maxLength) {
        issues.push({
          id: `max-length-${item.key}-${lang}`,
          key: item.key,
          lang,
          category: 'max-length',
          severity: 'warning',
          message: `Exceeds character limit (${val.length}/${item.maxLength} chars)`,
          details: `Current length in ${lang.toUpperCase()} is ${val.length}, exceeding limit ${item.maxLength}.`,
        });
      }

      // 7. Extreme Length Expansion (> 2.5x source length)
      if (lang !== effectiveSource && sourceVal && sourceVal.length >= 6 && val.length > sourceVal.length * 2.5) {
        issues.push({
          id: `expansion-${item.key}-${lang}`,
          key: item.key,
          lang,
          category: 'length-expansion',
          severity: 'info',
          message: `Text expanded by ${Math.round((val.length / sourceVal.length) * 100)}% (${sourceVal.length} → ${val.length} chars)`,
          details: 'Risk of UI button clipping on mobile displays.',
        });
      }
    }
  }

  if (Array.isArray(options?.usedKeys)) {
    const usedSet = new Set(options.usedKeys);
    const localeKeySet = new Set(items.map(i => i.key));

    for (const usedKey of usedSet) {
      if (!localeKeySet.has(usedKey)) {
        issues.push({
          id: `missing-in-locales-${usedKey}`,
          key: usedKey,
          category: 'missing-in-locales',
          severity: 'error',
          message: `Key "${usedKey}" is referenced in source code but missing from locale items`,
        });
      }
    }

    for (const localeKey of localeKeySet) {
      if (!usedSet.has(localeKey)) {
        issues.push({
          id: `unused-key-${localeKey}`,
          key: localeKey,
          category: 'unused-key',
          severity: 'warning',
          message: `Key "${localeKey}" is defined in locales but never referenced in scanned source code`,
        });
      }
    }
  }

  const errors = issues.filter(i => i.severity === 'error').length;
  const warnings = issues.filter(i => i.severity === 'warning').length;

  return {
    totalIssues: issues.length,
    errors,
    warnings,
    issues,
  };
}

export function unflattenObject(flatObj: Record<string, string>): Record<string, any> {
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(flatObj)) {
    const parts = key.split('.');
    if (parts.some(p => p === '__proto__' || p === 'constructor' || p === 'prototype')) {
      continue;
    }
    let current = result;
    let conflict = false;
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (!(part in current) || current[part] === undefined) {
        current[part] = {};
      } else if (typeof current[part] !== 'object' || current[part] === null || Array.isArray(current[part])) {
        conflict = true;
        break;
      }
      current = current[part];
    }
    if (!conflict) {
      const leaf = parts[parts.length - 1];
      if (typeof current[leaf] !== 'object' || current[leaf] === null) {
        current[leaf] = value;
      }
    }
  }
  return result;
}

export function exportFormat(
  items: TranslationItem[],
  lang: string,
  format: 'json-flat' | 'json-nested' | 'flutter-arb' | 'android-xml' | 'ios-strings' | 'typescript-dts' | 'xliff' | 'gettext-po'
): string {
  const map: Record<string, string> = {};
  for (const it of items) {
    if (it[lang] !== undefined) {
      map[it.key] = toText(it[lang]);
    }
  }

  switch (format) {
    case 'json-flat':
      return JSON.stringify(map, null, 2);

    case 'json-nested':
      return JSON.stringify(unflattenObject(map), null, 2);

    case 'flutter-arb': {
      const arb: Record<string, any> = { '@@locale': lang };
      for (const it of items) {
        const val = toText(it[lang]);
        arb[it.key] = val;
        const vars = extractVariables(val);
        const desc = it.description || '';
        if (vars.length > 0 || desc) {
          const meta: Record<string, any> = {};
          if (desc) meta.description = desc;
          if (vars.length > 0) {
            meta.placeholders = {};
            vars.forEach(v => {
              const clean = v.replace(/[{}]/g, '');
              meta.placeholders[clean] = { type: 'String', example: clean };
            });
          }
          arb[`@${it.key}`] = meta;
        }
      }
      return JSON.stringify(arb, null, 2);
    }

    case 'android-xml':
      return generateAndroidResources(
        items
          .filter(it => it[lang] !== undefined)
          .map(it => ({ key: it.key, value: toText(it[lang]), description: it.description }))
      );

    case 'ios-strings': {
      let str = `/* Localizable.strings (${lang.toUpperCase()}) - Generated by JSON Link */\n\n`;
      for (const [k, v] of Object.entries(map)) {
        const escapedKey = k.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        const escaped = v
          .replace(/\\/g, '\\\\')
          .replace(/"/g, '\\"')
          .replace(/\n/g, '\\n')
          .replace(/\r/g, '\\r');
        str += `"${escapedKey}" = "${escaped}";\n`;
      }
      return str;
    }

    case 'typescript-dts': {
      let dts = '/**\n * Auto-generated i18n Translation Schema\n * Generated by JSON Link\n */\n\n';
      dts += 'export interface TranslationKeys {\n';
      for (const k of Object.keys(map)) {
        dts += `  "${k}": string;\n`;
      }
      dts += '}\n\n';
      dts += 'export type TranslationKey = keyof TranslationKeys;\n';
      return dts;
    }

    case 'xliff': {
      const escapeXml = (s: string) =>
        s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const units = items
        .filter(it => it.key && it.key.trim())
        .map(it => {
          const src = it['en'] || it.key;
          const trg = toText(it[lang]);
          const note = it.description ? `\n        <note>${escapeXml(it.description)}</note>` : '';
          return `      <trans-unit id="${escapeXml(it.key)}">${note}\n        <source>${escapeXml(src)}</source>\n        <target>${escapeXml(trg)}</target>\n      </trans-unit>`;
        })
        .join('\n');
      return `<?xml version="1.0" encoding="UTF-8"?>\n<xliff version="1.2" xmlns="urn:oasis:names:tc:xliff:document:1.2">\n  <file source-language="en" target-language="${escapeXml(lang)}" datatype="plaintext" original="messages">\n    <body>\n${units}\n    </body>\n  </file>\n</xliff>\n`;
    }

    case 'gettext-po': {
      const escapePo = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
      const header = `msgid ""\nmsgstr ""\n"Project-Id-Version: JSON Link Localization\\n"\n"MIME-Version: 1.0\\n"\n"Content-Type: text/plain; charset=UTF-8\\n"\n"Language: ${escapePo(lang)}\\n"\n\n`;
      const body = items
        .filter(it => it.key && it.key.trim())
        .map(it => {
          const comment = it.description
            ? it.description
                .split(/\r?\n/)
                .map(line => `#. ${line}`)
                .join('\n') + '\n'
            : '';
          const keyRef = `#: ${it.key.replace(/[\r\n]+/g, ' ')}\n`;
          const srcText = it['en'] || it.key;
          const trgText = toText(it[lang]);
          return `${comment}${keyRef}msgid "${escapePo(srcText)}"\nmsgstr "${escapePo(trgText)}"\n`;
        })
        .join('\n');
      return header + body;
    }
  }
}
