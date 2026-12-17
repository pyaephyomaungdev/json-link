#!/usr/bin/env node

import * as readline from 'readline';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import {
  isZawgyi,
  zawgyiToUnicode,
  unicodeToZawgyi,
  validateVariables,
  lintTranslations,
  scanSourceKeys,
  exportFormat,
  TranslationItem,
} from './tools.js';

interface JsonRpcRequest {
  jsonrpc: string;
  id?: number | string;
  method: string;
  params?: any;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id?: number | string;
  result?: any;
  error?: {
    code: number;
    message: string;
    data?: any;
  };
}

const ALLOWED_FILE_EXTENSIONS = ['.json', '.jsonlink', '.arb', '.xml', '.strings', '.yaml', '.yml', '.csv', '.xlf', '.xliff', '.po', '.pot'];

export function isSafeFilePath(filePath: string, workspaceRoot?: string): boolean {
  if (!filePath || typeof filePath !== 'string' || filePath.includes('\0')) return false;

  let root: string;
  try {
    root = fs.realpathSync(workspaceRoot || process.env.JSONLINK_WORKSPACE || process.cwd());
  } catch {
    return false;
  }

  const target = path.resolve(root, filePath);
  let canonicalTarget = target;
  if (fs.existsSync(target)) {
    try {
      canonicalTarget = fs.realpathSync(target);
    } catch {
      return false;
    }
  } else {
    const parentDir = path.dirname(target);
    if (fs.existsSync(parentDir)) {
      try {
        canonicalTarget = path.join(fs.realpathSync(parentDir), path.basename(target));
      } catch {
        return false;
      }
    }
  }

  const rel = path.relative(root, canonicalTarget);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return false;
  }

  const segments = rel.split(path.sep).filter(Boolean);
  if (segments.some(seg => seg.startsWith('.'))) {
    return false;
  }

  const ext = path.extname(canonicalTarget).toLowerCase();
  return ALLOWED_FILE_EXTENSIONS.includes(ext);
}

function unescapeQuotedString(s: string): string {
  return s.replace(/\\([\\"nt])/g, (_, ch: string) => {
    if (ch === 'n') return '\n';
    if (ch === 't') return '\t';
    return ch;
  });
}

function scanIosStrings(raw: string): Array<{ key: string; value: string }> {
  const items: Array<{ key: string; value: string }> = [];
  const len = raw.length;
  let i = 0;

  const readQuoted = (): string | null => {
    if (i >= len || raw[i] !== '"') return null;
    i++; // skip opening quote
    const start = i;
    while (i < len) {
      const ch = raw[i];
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '"') {
        const inner = raw.slice(start, i);
        i++; // skip closing quote
        return inner;
      }
      i++;
    }
    return null;
  };

  while (i < len) {
    if (raw[i] === '/' && raw[i + 1] === '*') {
      const end = raw.indexOf('*/', i + 2);
      i = end === -1 ? len : end + 2;
      continue;
    }
    if (raw[i] === '/' && raw[i + 1] === '/') {
      const end = raw.indexOf('\n', i + 2);
      i = end === -1 ? len : end + 1;
      continue;
    }
    if (raw[i] !== '"') {
      i++;
      continue;
    }
    const keyRaw = readQuoted();
    if (keyRaw === null) break;
    while (i < len && /\s/.test(raw[i])) i++;
    if (raw[i] !== '=') continue;
    i++;
    while (i < len && /\s/.test(raw[i])) i++;
    const valRaw = readQuoted();
    if (valRaw === null) continue;
    while (i < len && /\s/.test(raw[i])) i++;
    if (raw[i] !== ';') continue;
    i++;
    items.push({
      key: unescapeQuotedString(keyRaw),
      value: unescapeQuotedString(valRaw),
    });
  }

  return items;
}

function extractTagContent(xml: string, tagName: string): string | null {
  const lower = xml.toLowerCase();
  const openPrefix = `<${tagName.toLowerCase()}`;
  const closeTag = `</${tagName.toLowerCase()}>`;
  const start = lower.indexOf(openPrefix);
  if (start === -1) return null;
  const openEnd = xml.indexOf('>', start);
  if (openEnd === -1) return null;
  const end = lower.indexOf(closeTag, openEnd + 1);
  if (end === -1) return null;
  return xml.slice(openEnd + 1, end);
}

function scanXmlUnits(
  xml: string,
  tagName: 'string' | 'trans-unit' | 'unit',
  attrName: 'name' | 'id'
): Array<{ key: string; body: string }> {
  const results: Array<{ key: string; body: string }> = [];
  const lower = xml.toLowerCase();
  const openPrefix = `<${tagName}`;
  const closeTag = `</${tagName}>`;
  const attrRegex = new RegExp(`\\b${attrName}=(["'])([^"']+)\\1`, 'i');
  let cursor = 0;

  while (cursor < xml.length) {
    const start = lower.indexOf(openPrefix, cursor);
    if (start === -1) break;
    const nextChar = lower[start + openPrefix.length];
    if (nextChar && !/[\s>]/.test(nextChar)) {
      cursor = start + openPrefix.length;
      continue;
    }
    const openEnd = xml.indexOf('>', start);
    if (openEnd === -1) break;
    const end = lower.indexOf(closeTag, openEnd + 1);
    if (end === -1) break;

    const openTag = xml.slice(start, openEnd + 1);
    const attrMatch = openTag.match(attrRegex);
    if (attrMatch) {
      results.push({
        key: attrMatch[2].trim(),
        body: xml.slice(openEnd + 1, end),
      });
    }
    cursor = end + closeTag.length;
  }

  return results;
}

const TOOLS_MANIFEST = [
  {
    name: 'read_translations',
    description: 'Read and parse an i18n translation file (JSON, YAML, Android XML, iOS strings) into structured items.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Absolute or relative path to the translation file (e.g. locales/en.json or project.jsonlink)',
        },
        content: {
          type: 'string',
          description: 'Raw string content of the translation file (if not reading from disk)',
        },
      },
    },
  },
  {
    name: 'lint_translations',
    description: 'Audit translations for missing keys, trailing whitespace, variable mismatches, Zawgyi font encoding, and text expansion.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Path to a JSON Link project file (.jsonlink) or locale JSON file',
        },
        items: {
          type: 'array',
          description: 'Array of translation item objects with key, description, and language fields',
          items: { type: 'object' },
        },
        languages: {
          type: 'array',
          items: { type: 'string' },
          description: 'List of language codes in dataset (e.g. ["en", "my", "th"])',
        },
        sourceLang: {
          type: 'string',
          description: 'Source reference language (default: "en")',
        },
        ignoreExtraVariables: {
          type: 'boolean',
          description: 'Suppress warnings for extra placeholders present in target but not in source (default: false)',
        },
        scanDir: {
          type: 'string',
          description: 'Optional workspace-relative source directory to scan for t(...) calls and report unused/missing keys',
        },
      },
    },
  },
  {
    name: 'convert_zawgyi',
    description: 'Losslessly convert text between legacy Myanmar Zawgyi font encoding and international Myanmar Unicode standard.',
    inputSchema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: 'Myanmar text to convert or inspect',
        },
        direction: {
          type: 'string',
          enum: ['zawgyi_to_unicode', 'unicode_to_zawgyi', 'auto'],
          description: 'Conversion direction. "auto" detects Zawgyi font encoding automatically (default).',
        },
      },
      required: ['text'],
    },
  },
  {
    name: 'validate_variables',
    description: 'Verify interpolation variables ({name}, %s, {{count}}, $user) between source and translated strings, reporting missing variables as invalid and extra variables.',
    inputSchema: {
      type: 'object',
      properties: {
        sourceText: {
          type: 'string',
          description: 'Original source sentence (e.g. "Welcome, {username}!")',
        },
        targetText: {
          type: 'string',
          description: 'Translated sentence to validate (e.g. "ကြိုဆိုပါသည် {username}!")',
        },
      },
      required: ['sourceText', 'targetText'],
    },
  },
  {
    name: 'export_bundle',
    description: 'Generate multi-platform localization files (Next.js JSON, Flutter ARB, iOS strings, Android XML, TypeScript d.ts).',
    inputSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          description: 'Array of translation item objects',
          items: { type: 'object' },
        },
        language: {
          type: 'string',
          description: 'Target language code (e.g. "en", "my", "ja")',
        },
        format: {
          type: 'string',
          enum: ['json-flat', 'json-nested', 'flutter-arb', 'android-xml', 'ios-strings', 'typescript-dts', 'xliff', 'gettext-po'],
          description: 'Target export file format',
        },
      },
      required: ['items', 'language', 'format'],
    },
  },
];

export function handleToolCall(name: string, args: any): any {
  switch (name) {
    case 'convert_zawgyi': {
      const text = args.text || '';
      const isZg = isZawgyi(text);
      const direction = args.direction || 'auto';

      let converted = text;
      let actionTaken = 'none';

      if (direction === 'unicode_to_zawgyi') {
        converted = unicodeToZawgyi(text);
        actionTaken = 'unicode_to_zawgyi';
      } else if (direction === 'zawgyi_to_unicode' || (direction === 'auto' && isZg)) {
        converted = zawgyiToUnicode(text);
        actionTaken = 'zawgyi_to_unicode';
      }

      return {
        original: text,
        converted,
        isZawgyiDetected: isZg,
        actionTaken,
      };
    }

    case 'validate_variables': {
      const result = validateVariables(args.sourceText || '', args.targetText || '');
      return result;
    }

    case 'lint_translations': {
      let items: TranslationItem[] = args.items || [];
      let languages: string[] = args.languages || [];

      if (args.filePath) {
        if (!isSafeFilePath(args.filePath)) {
          return { error: `Access denied: only translation files (${ALLOWED_FILE_EXTENSIONS.join(', ')}) can be accessed.` };
        }
        const p = path.resolve(args.filePath);
        if (fs.existsSync(p)) {
          const content = fs.readFileSync(p, 'utf8');
          try {
            const parsed = JSON.parse(content);
            if (parsed.format === 'jsonlink' && Array.isArray(parsed.items)) {
              items = parsed.items;
              languages = parsed.languages || [];
            } else if (typeof parsed === 'object' && !Array.isArray(parsed)) {
              // Single locale json
              const langMatch = path.basename(p).replace(/\.json$/i, '');
              languages = [langMatch || 'en'];
              items = Object.entries(parsed).map(([key, val]) => ({
                key,
                [langMatch || 'en']: String(val),
              }));
            }
          } catch (e: any) {
            return { error: `Failed to parse JSON at ${args.filePath}: ${e.message}` };
          }
        } else {
          return { error: `File not found: ${args.filePath}` };
        }
      }

      if (languages.length === 0 && items.length > 0) {
        const langSet = new Set<string>();
        items.forEach(i => {
          Object.keys(i).forEach(k => {
            if (k !== 'key' && k !== 'description' && k !== 'status' && k !== 'maxLength' && k !== 'contextUrl') {
              langSet.add(k);
            }
          });
        });
        languages = Array.from(langSet);
      }

      let usedKeys: string[] | undefined;
      if (typeof args.scanDir === 'string' && args.scanDir.trim()) {
        const cwd = path.resolve(process.cwd());
        const resolvedScanDir = path.resolve(cwd, args.scanDir.trim());
        if (resolvedScanDir !== cwd && !resolvedScanDir.startsWith(cwd + path.sep)) {
          return { error: 'Access denied: scanDir must remain within the workspace root.' };
        }
        if (fs.existsSync(resolvedScanDir)) {
          usedKeys = scanSourceKeys(resolvedScanDir);
        }
      }

      const report = lintTranslations(items, languages, args.sourceLang || 'en', {
        ignoreExtraVariables: Boolean(args.ignoreExtraVariables),
        usedKeys,
      });
      return {
        totalKeys: items.length,
        languages,
        ...report,
      };
    }

    case 'export_bundle': {
      const items: TranslationItem[] = args.items || [];
      const lang: string = args.language || 'en';
      const format = args.format || 'json-nested';
      const output = exportFormat(items, lang, format);
      return {
        language: lang,
        format,
        fileContent: output,
      };
    }

    case 'read_translations': {
      let raw = args.content || '';
      const fileExt = args.filePath ? path.extname(args.filePath).toLowerCase() : '';
      if (args.filePath) {
        if (!isSafeFilePath(args.filePath)) {
          return { error: `Access denied: only translation files (${ALLOWED_FILE_EXTENSIONS.join(', ')}) inside the workspace can be accessed.` };
        }
        const root = fs.realpathSync(process.env.JSONLINK_WORKSPACE || process.cwd());
        const p = path.resolve(root, args.filePath);
        if (fs.existsSync(p)) {
          raw = fs.readFileSync(p, 'utf8');
        } else {
          return { error: `File not found: ${args.filePath}` };
        }
      }

      const tryParseJsonFormat = () => {
        const parsed = JSON.parse(raw);
        if (parsed.format === 'jsonlink') {
          return {
            type: 'jsonlink-project',
            name: parsed.name,
            languages: parsed.languages,
            totalKeys: parsed.items.length,
            items: parsed.items,
          };
        } else if (parsed['@@locale'] || Object.keys(parsed).some(k => k.startsWith('@'))) {
          const lang = parsed['@@locale'] || 'en';
          const descriptions: Record<string, string> = {};
          for (const [k, v] of Object.entries(parsed)) {
            if (k.startsWith('@') && !k.startsWith('@@') && typeof v === 'object' && v !== null) {
              if ((v as any).description) descriptions[k.slice(1)] = (v as any).description;
            }
          }
          const items: TranslationItem[] = [];
          for (const [k, v] of Object.entries(parsed)) {
            if (!k.startsWith('@')) {
              const it: TranslationItem = { key: k, [lang]: String(v ?? '') };
              if (descriptions[k]) it.description = descriptions[k];
              items.push(it);
            }
          }
          return {
            type: 'flutter-arb',
            locale: lang,
            totalKeys: items.length,
            items,
          };
        } else {
          return {
            type: 'json-object',
            keysCount: Object.keys(parsed).length,
            data: parsed,
          };
        }
      };

      const trimmedRaw = raw.trimStart();
      if (
        fileExt === '.json' ||
        fileExt === '.jsonlink' ||
        fileExt === '.arb' ||
        trimmedRaw.startsWith('{') ||
        trimmedRaw.startsWith('[')
      ) {
        try {
          return tryParseJsonFormat();
        } catch {
          // Fall through to non-JSON format detection if content is not valid JSON
        }
      }

      // 1. Android strings.xml
      if (raw.includes('<resources') || raw.includes('<string name=')) {
        const units = scanXmlUnits(raw, 'string', 'name');
        const items = units.map(u => ({ key: u.key, value: u.body.trim() }));
        return {
          type: 'android-xml',
          totalKeys: items.length,
          items,
        };
      }

      // 2. iOS Localizable.strings
      if (fileExt === '.strings' || (raw.includes('=') && raw.includes('";'))) {
        const items = scanIosStrings(raw);
        if (items.length > 0 || fileExt === '.strings') {
          return {
            type: 'ios-strings',
            totalKeys: items.length,
            items,
          };
        }
      }

      // 3. XLIFF (.xlf, .xliff)
      if (raw.includes('<xliff') || raw.includes('<unit id=') || raw.includes('<trans-unit')) {
        const transUnits = scanXmlUnits(raw, 'trans-unit', 'id');
        const units = transUnits.length > 0 ? transUnits : scanXmlUnits(raw, 'unit', 'id');
        const items = units.map(u => {
          const targetVal = extractTagContent(u.body, 'target');
          const sourceVal = extractTagContent(u.body, 'source');
          const val = targetVal !== null ? targetVal : sourceVal !== null ? sourceVal : '';
          return { key: u.key, value: val.trim() };
        });
        return {
          type: 'xliff',
          totalKeys: items.length,
          items,
        };
      }

      // 4. GNU gettext (.po, .pot)
      if (raw.includes('msgid ') && raw.includes('msgstr ')) {
        const lines = raw.split(/\r?\n/);
        const items: Array<{ key: string; value: string }> = [];
        let pendingKeyRef = '';
        let currentKey = '';
        let currentVal = '';
        let mode: 'none' | 'msgid' | 'msgstr' = 'none';
        let isKeyFromRef = false;

        const flush = () => {
          if (currentKey && currentKey.trim()) {
            items.push({ key: currentKey, value: currentVal });
          }
          currentKey = '';
          currentVal = '';
          isKeyFromRef = false;
          mode = 'none';
        };

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          if (trimmed.startsWith('#')) {
            if (trimmed.startsWith('#:')) {
              const ref = trimmed.slice(2).trim();
              if (ref) pendingKeyRef = ref;
            }
            continue;
          }
          if (trimmed.startsWith('msgid ')) {
            flush();
            mode = 'msgid';
            const m = trimmed.match(/^msgid\s+"(.*)"$/);
            if (m) {
              const rawMsgid = unescapeQuotedString(m[1]);
              isKeyFromRef = Boolean(pendingKeyRef);
              currentKey = pendingKeyRef || rawMsgid;
              pendingKeyRef = '';
            }
          } else if (trimmed.startsWith('msgstr ')) {
            mode = 'msgstr';
            const m = trimmed.match(/^msgstr\s+"(.*)"$/);
            if (m) {
              currentVal = unescapeQuotedString(m[1]);
            }
          } else if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
            const valStr = unescapeQuotedString(trimmed.slice(1, -1));
            if (mode === 'msgid') {
              if (!isKeyFromRef) currentKey += valStr;
            } else if (mode === 'msgstr') {
              currentVal += valStr;
            }
          }
        }
        flush();

        return {
          type: 'gettext-po',
          totalKeys: items.length,
          items,
        };
      }

      // 5. Fallback JSON
      try {
        return tryParseJsonFormat();
      } catch (err: any) {
        return { error: `Failed to parse translation content: ${err.message}` };
      }
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

const isMain =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  // Setup JSON-RPC over stdio
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false,
  });

  rl.on('line', line => {
    const trimmed = line.trim();
    if (!trimmed) return;

    try {
      const req: JsonRpcRequest = JSON.parse(trimmed);

      // Handle MCP protocol methods
      if (req.method === 'initialize') {
        const resp: JsonRpcResponse = {
          jsonrpc: '2.0',
          id: req.id,
          result: {
            protocolVersion: '2024-11-05',
            capabilities: {
              tools: {},
            },
            serverInfo: {
              name: 'json-link-mcp',
              version: '1.0.0',
              description: 'Model Context Protocol server for JSON Link i18n & Myanmar translation tools',
            },
          },
        };
        process.stdout.write(JSON.stringify(resp) + '\n');
        return;
      }

      if (req.method === 'notifications/initialized') {
        // Client confirmed initialized, no reply needed
        return;
      }

      if (req.method === 'ping') {
        const resp: JsonRpcResponse = {
          jsonrpc: '2.0',
          id: req.id,
          result: {},
        };
        process.stdout.write(JSON.stringify(resp) + '\n');
        return;
      }

      if (req.method === 'tools/list') {
        const resp: JsonRpcResponse = {
          jsonrpc: '2.0',
          id: req.id,
          result: {
            tools: TOOLS_MANIFEST,
          },
        };
        process.stdout.write(JSON.stringify(resp) + '\n');
        return;
      }

      if (req.method === 'tools/call') {
        const toolName = req.params?.name;
        const toolArgs = req.params?.arguments || {};

        try {
          const result = handleToolCall(toolName, toolArgs);
          const resp: JsonRpcResponse = {
            jsonrpc: '2.0',
            id: req.id,
            result: {
              content: [
                {
                  type: 'text',
                  text: typeof result === 'string' ? result : JSON.stringify(result, null, 2),
                },
              ],
            },
          };
          process.stdout.write(JSON.stringify(resp) + '\n');
        } catch (err: any) {
          const resp: JsonRpcResponse = {
            jsonrpc: '2.0',
            id: req.id,
            error: {
              code: -32000,
              message: err?.message || 'Tool execution error',
            },
          };
          process.stdout.write(JSON.stringify(resp) + '\n');
        }
        return;
      }

      // Default error for unsupported method
      if (req.id !== undefined) {
        const resp: JsonRpcResponse = {
          jsonrpc: '2.0',
          id: req.id,
          error: {
            code: -32601,
            message: `Method '${req.method}' not implemented`,
          },
        };
        process.stdout.write(JSON.stringify(resp) + '\n');
      }
    } catch (err: any) {
      process.stderr.write(`Failed to parse JSON-RPC line: ${err.message}\n`);
    }
  });

  process.stderr.write('JSON Link MCP Server started (stdio JSON-RPC 2.0)\n');
}
