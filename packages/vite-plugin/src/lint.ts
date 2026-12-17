import fs from 'node:fs';
import path from 'node:path';
import { readLocalesFromDisk } from './fsUtils.js';

export interface LintIssue {
  type:
    | 'missing_key'
    | 'empty_translation'
    | 'placeholder_mismatch'
    | 'zawgyi_encoding'
    | 'unused_key'
    | 'missing_in_locales';
  severity: 'error' | 'warning';
  key: string;
  language: string;
  message: string;
  sourceValue?: string;
  targetValue?: string;
}

export interface LintOptions {
  ignoreExtraVariables?: boolean;
  scanDir?: string;
}

export interface LintResult {
  success: boolean;
  totalKeys: number;
  languages: string[];
  errorCount: number;
  warningCount: number;
  issues: LintIssue[];
}

/**
 * Extracts interpolation placeholders across ICU ({name}, {count, plural, ...}, #, {amount, number, currency}),
 * Mustache ({{name}}), Printf (%s, %1$s, %(user)s), and Positional ($1) syntaxes.
 */
export function extractPlaceholders(text: string): string[] {
  if (!text || typeof text !== 'string') return [];
  const results = new Set<string>();

  // 1. ICU plural/select selector: {count, plural, ...} -> 'count' (+ '#' if plural body uses '#')
  const icuSelectorRegex = /\{([a-zA-Z0-9_.-]+)\s*,\s*(?:plural|select|selectordinal)\b/gi;
  let icuMatch: RegExpExecArray | null;
  while ((icuMatch = icuSelectorRegex.exec(text)) !== null) {
    results.add(icuMatch[1]);

    const matchedType = icuMatch[0].toLowerCase();
    if (matchedType.includes('plural') || matchedType.includes('selectordinal')) {
      const startIndex = icuMatch.index;
      let depth = 0;
      let endIndex = -1;
      for (let i = startIndex; i < text.length; i++) {
        if (text[i] === '{') depth++;
        else if (text[i] === '}') {
          depth--;
          if (depth === 0) {
            endIndex = i;
            break;
          }
        }
      }
      if (endIndex !== -1 && text.slice(startIndex, endIndex).includes('#')) {
        results.add('#');
      }
    }
  }

  // 2. General placeholders: {{mustache}}, {icu}, {amount, number, currency}, %s, %1$s, %(user)s, $1
  const variableRegex =
    /(?:\{\{[a-zA-Z0-9_.-]+\}\}|\{[a-zA-Z0-9_.-]+(?:,\s*(?:number|date|time)(?:,[^{}]+)?)?\}|%[0-9]*\$?[a-zA-Z]|%\([a-zA-Z0-9_.-]+\)[a-zA-Z]|\$[0-9]+)/g;
  let match: RegExpExecArray | null;
  while ((match = variableRegex.exec(text)) !== null) {
    const token = match[0];
    const idx = match.index;
    if (token.startsWith('{') && !token.startsWith('{{') && idx > 0) {
      const prevChar = text[idx - 1];
      const prev = text.slice(Math.max(0, idx - 10), idx);
      // Skip ICU branch subclauses like "=1 {One}", "other {Many}", or "male{He}"
      if (/[a-zA-Z0-9_=-]/.test(prevChar) || /(?:=\d+|other|few|many|zero|one)\s+$/i.test(prev)) {
        continue;
      }
    }

    if (token.startsWith('{') && !token.startsWith('{{')) {
      results.add(token.slice(1, -1));
    } else {
      results.add(token);
    }
  }

  return Array.from(results);
}

function formatPlaceholder(p: string): string {
  if (p === '#' || p.startsWith('{{') || p.startsWith('%') || p.startsWith('$')) {
    return p;
  }
  return `{${p}}`;
}

/**
 * Detects legacy Zawgyi encoding patterns in Burmese text
 */
export function isZawgyiDetected(text: string): boolean {
  if (!text || typeof text !== 'string') return false;
  // Specific Zawgyi ordering: e-vowel preceding consonant or tall-aa misplacement
  const zawgyiPattern = /[\u1031\u103b\u107e\u107f\u1080\u1081\u1082\u1083\u1084][\u1000-\u1021]/;
  const zawgyiKinzi = /\u1064/;
  return zawgyiPattern.test(text) || zawgyiKinzi.test(text);
}

/**
 * Finds the project's localization directory automatically
 */
export function resolveLocalesDirectory(targetDir: string, explicitDir?: string): string | null {
  if (explicitDir) {
    const candidate = path.resolve(targetDir, explicitDir);
    if (fs.existsSync(candidate)) return candidate;
  }

  const commonPaths = [
    'src/locales',
    'locales',
    'src/translations',
    'translations',
    'src/i18n',
    'i18n',
  ];

  for (const rel of commonPaths) {
    const candidate = path.resolve(targetDir, rel);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      return candidate;
    }
  }

  return null;
}

const SCAN_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.svelte', '.dart']);
const SCAN_SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'build', '.next', 'coverage']);

/**
 * Recursively scans source files for static translation key calls such as
 * t('key'), i18n.t("key"), $t('key'), or translate('key').
 */
export function scanSourceForTranslationKeys(srcDir: string): Set<string> {
  const keys = new Set<string>();
  if (!srcDir || !fs.existsSync(srcDir)) {
    return keys;
  }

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
        if (!SCAN_SKIP_DIRS.has(entry.name)) {
          walk(path.join(dir, entry.name));
        }
        continue;
      }
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!SCAN_EXTENSIONS.has(ext)) continue;

      try {
        const content = fs.readFileSync(path.join(dir, entry.name), 'utf-8');
        let match: RegExpExecArray | null;
        keyCallRegex.lastIndex = 0;
        while ((match = keyCallRegex.exec(content)) !== null) {
          if (match[2]) {
            keys.add(match[2]);
          }
        }
      } catch {
        // Ignore unreadable files
      }
    }
  };

  walk(srcDir);
  return keys;
}

/**
 * Executes headless linting across all locale files in a directory
 */
export function runLint(
  targetDir = process.cwd(),
  explicitDir?: string,
  options?: LintOptions
): LintResult {
  const localesDir = resolveLocalesDirectory(targetDir, explicitDir);

  if (!localesDir) {
    return {
      success: false,
      totalKeys: 0,
      languages: [],
      errorCount: 1,
      warningCount: 0,
      issues: [
        {
          type: 'missing_key',
          severity: 'error',
          key: '*',
          language: '*',
          message: `Locales directory not found in ${targetDir}. Checked src/locales, locales, src/i18n.`,
        },
      ],
    };
  }

  const { languages, records } = readLocalesFromDisk(localesDir);
  const issues: LintIssue[] = [];

  if (languages.length === 0) {
    return {
      success: false,
      totalKeys: 0,
      languages: [],
      errorCount: 1,
      warningCount: 0,
      issues: [
        {
          type: 'missing_key',
          severity: 'error',
          key: '*',
          language: '*',
          message: `No language JSON files found in ${localesDir}`,
        },
      ],
    };
  }

  const baseLang = languages.includes('en') ? 'en' : languages[0];

  for (const record of records) {
    const recordMap = record as Record<string, string>;
    const baseVal = recordMap[baseLang] || '';

    // Check all languages
    for (const lang of languages) {
      const val = recordMap[lang];

      // 1. Missing Key
      if (val === undefined) {
        issues.push({
          type: 'missing_key',
          severity: 'error',
          key: record.key,
          language: lang,
          message: `Key missing in "${lang}.json" (present in base "${baseLang}")`,
          sourceValue: baseVal,
        });
        continue;
      }

      // 2. Empty Translation
      if (val.trim() === '') {
        issues.push({
          type: 'empty_translation',
          severity: 'warning',
          key: record.key,
          language: lang,
          message: `Empty translation string in "${lang}.json"`,
          sourceValue: baseVal,
        });
        continue;
      }

      // 3. Placeholder Mismatch (against base language)
      if (lang !== baseLang && baseVal) {
        const basePlaceholders = extractPlaceholders(baseVal);
        const targetPlaceholders = extractPlaceholders(val);

        const missing = basePlaceholders.filter(p => !targetPlaceholders.includes(p));
        if (missing.length > 0) {
          issues.push({
            type: 'placeholder_mismatch',
            severity: 'error',
            key: record.key,
            language: lang,
            message: `Missing placeholder variable(s): ${missing.map(formatPlaceholder).join(', ')}`,
            sourceValue: baseVal,
            targetValue: val,
          });
        }

        if (!options?.ignoreExtraVariables) {
          const extra = targetPlaceholders.filter(p => !basePlaceholders.includes(p));
          if (extra.length > 0) {
            issues.push({
              type: 'placeholder_mismatch',
              severity: 'warning',
              key: record.key,
              language: lang,
              message: `Extra placeholder variable(s) not in "${baseLang}": ${extra.map(formatPlaceholder).join(', ')}`,
              sourceValue: baseVal,
              targetValue: val,
            });
          }
        }
      }

      // 4. Zawgyi encoding detection for Burmese locale
      if (lang === 'my' && isZawgyiDetected(val)) {
        issues.push({
          type: 'zawgyi_encoding',
          severity: 'warning',
          key: record.key,
          language: lang,
          message: `Legacy Zawgyi font encoding detected instead of Unicode`,
          targetValue: val,
        });
      }
    }
  }

  // 5. Unused / Missing key scan against source directory
  if (options?.scanDir) {
    const resolvedScanDir = path.isAbsolute(options.scanDir)
      ? options.scanDir
      : path.resolve(targetDir, options.scanDir);
    if (fs.existsSync(resolvedScanDir)) {
      const usedKeys = scanSourceForTranslationKeys(resolvedScanDir);
      const localeKeySet = new Set(records.map(r => r.key));

      for (const usedKey of usedKeys) {
        if (!localeKeySet.has(usedKey)) {
          issues.push({
            type: 'missing_in_locales',
            severity: 'error',
            key: usedKey,
            language: '*',
            message: `Key "${usedKey}" is referenced in source code but missing from locale files`,
          });
        }
      }

      for (const localeKey of localeKeySet) {
        if (!usedKeys.has(localeKey)) {
          issues.push({
            type: 'unused_key',
            severity: 'warning',
            key: localeKey,
            language: '*',
            message: `Key "${localeKey}" is defined in locale files but never referenced in ${options.scanDir}`,
          });
        }
      }
    }
  }

  const errorCount = issues.filter(i => i.severity === 'error').length;
  const warningCount = issues.filter(i => i.severity === 'warning').length;

  return {
    success: errorCount === 0,
    totalKeys: records.length,
    languages,
    errorCount,
    warningCount,
    issues,
  };
}
