import { GitHubProjectConfig, TranslationItem } from '@/types';
import {
  KeyCollisionEntry,
  KeyCollisionWarning,
  collectKeyCollisions,
  localePathFromFile,
  mergeTranslations,
  parseAndroidXml,
  parseArbFile,
  parseIosStrings,
  parseJsonFileWithReport,
  parsePoFile,
  parseSpreadsheet,
  parseXliffFile,
  parseYamlFileWithReport,
} from './parser';
import { isProjectFileEncrypted, parseProjectFile } from './project';

type LangMap = Record<string, Record<string, string>>;

export type ImportedFiles =
  | { kind: 'encrypted'; name: string; content: string }
  | {
      kind: 'ok';
      items: TranslationItem[];
      languages: string[];
      keyCollisions: KeyCollisionWarning[];
      /** Set when the first file with content was a .jsonlink project. */
      project?: { name?: string; githubSync?: GitHubProjectConfig };
    };

function tryParseProject(text: string) {
  try {
    const project = parseProjectFile(text);
    return project.items?.length > 0 ? project : null;
  } catch {
    return null;
  }
}

/** Reads dropped or picked files of any supported format into one table. */
export async function importLocaleFiles(files: ArrayLike<File>): Promise<ImportedFiles> {
  let items: TranslationItem[] = [];
  let languages: string[] = [];
  let project: { name?: string; githubSync?: GitHubProjectConfig } | undefined;
  const sources: Array<{
    name: string;
    sourcesByLang: Record<string, Record<string, KeyCollisionEntry[]>>;
  }> = [];

  const addLangMap = (data: LangMap) => {
    const merged = mergeTranslations(items, languages, data);
    items = merged.items;
    languages = merged.languages;
  };

  const addRows = (
    rows: TranslationItem[],
    rowLanguages: string[],
    mergeInto: (target: TranslationItem, row: TranslationItem) => void
  ) => {
    if (items.length === 0) {
      items = rows;
      languages = rowLanguages;
      return;
    }
    languages = [...new Set([...languages, ...rowLanguages])];
    const byKey = new Map(items.map(item => [item.key, item]));
    for (const row of rows) {
      const target = byKey.get(row.key);
      if (target) {
        mergeInto(target, row);
      } else {
        items.push({ ...row });
        byKey.set(row.key, row);
      }
    }
  };

  const fillTranslations = (rowLanguages: string[]) => (target: TranslationItem, row: TranslationItem) => {
    for (const lang of rowLanguages) {
      if (row[lang] !== undefined && row[lang] !== '') target[lang] = row[lang];
    }
    if (row.description && !target.description) target.description = row.description;
  };

  for (const file of Array.from(files)) {
    const ext = file.name.split('.').pop()?.toLowerCase();
    switch (ext) {
      case 'json':
      case 'jsonlink': {
        const text = await file.text();
        if (isProjectFileEncrypted(text)) {
          return { kind: 'encrypted', name: file.name, content: text };
        }
        const mayBeProject =
          ext === 'jsonlink' || (text.includes('"format"') && text.includes('"jsonlink"'));
        const parsedProject = mayBeProject ? tryParseProject(text) : null;
        if (parsedProject) {
          const isFirst = items.length === 0;
          if (isFirst) project = { name: parsedProject.name, githubSync: parsedProject.githubSync };
          addRows(
            parsedProject.items,
            parsedProject.languages || (isFirst ? ['en', 'my'] : []),
            (target, row) => Object.assign(target, row)
          );
          break;
        }
        const parsed = parseJsonFileWithReport(text, file.name);
        sources.push({ name: file.name, sourcesByLang: parsed.sourcesByLang });
        addLangMap(parsed.data);
        break;
      }
      case 'yaml':
      case 'yml': {
        const parsed = parseYamlFileWithReport(await file.text(), file.name);
        sources.push({ name: file.name, sourcesByLang: parsed.sourcesByLang });
        addLangMap(parsed.data);
        break;
      }
      case 'xlsx':
      case 'xls':
      case 'csv': {
        const parsed = await parseSpreadsheet(await file.arrayBuffer());
        addRows(parsed.items, parsed.languages, fillTranslations(parsed.languages));
        break;
      }
      case 'arb': {
        const parsed = parseArbFile(await file.text(), file.name);
        addRows(parsed.items, parsed.languages, fillTranslations(parsed.languages));
        break;
      }
      case 'xml':
        addLangMap(parseAndroidXml(await file.text(), localePathFromFile(file)));
        break;
      case 'strings':
        addLangMap(parseIosStrings(await file.text(), localePathFromFile(file)));
        break;
      case 'xlf':
      case 'xliff':
        addLangMap(parseXliffFile(await file.text(), file.name));
        break;
      case 'po':
      case 'pot':
        addLangMap(parsePoFile(await file.text(), file.name));
        break;
    }
  }

  return { kind: 'ok', items, languages, keyCollisions: collectKeyCollisions(sources), project };
}
