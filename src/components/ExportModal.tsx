import React, { useState, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogBody,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import {
  FileSpreadsheet,
  FileText,
  Archive,
  Download,
  Check,
  Copy,
  Code2,
  Smartphone,
  Layers,
  Package,
  Zap,
  AlertTriangle,
} from 'lucide-react';
import { TranslationItem, ExportOptions, ExportFormat } from '@/types';
import { detectNestedKeyConflicts } from '@/lib/parser';
import {
  exportToExcel,
  exportToCsv,
  exportToJsonZip,
  exportToCombinedJson,
  exportToYamlZip,
  exportToAndroidXmlZip,
  exportToIosStringsZip,
  exportToArbZip,
  exportToTypeScriptDts,
  exportAllAsProjectBundle,
  exportToViteStarterZip,
  exportToXliffZip,
  exportToPoZip,
  generateXliff,
  generatePo,
  generateLanguageJsonData,
  generateArbData,
  objectToYaml,
} from '@/lib/exporter';

interface ExportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: TranslationItem[];
  languages: string[];
  defaultFilename?: string;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onOpenChange,
  items,
  languages,
  defaultFilename,
}) => {
  const [activeTab, setActiveTab] = useState<ExportFormat>(() => {
    const saved = localStorage.getItem('jsonlink_last_export_format') as ExportFormat;
    const validFormats: ExportFormat[] = [
      'excel', 'csv', 'json-zip', 'json-combined', 'yaml-zip',
      'android-xml', 'ios-strings', 'arb-zip', 'typescript-dts', 'project-bundle', 'vite-starter',
      'xliff-zip', 'gettext-po'
    ];
    return validFormats.includes(saved) ? saved : 'excel';
  });
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'bundles' | 'platform' | 'data'>('all');
  const [nested, setNested] = useState(false);
  const [indent, setIndent] = useState(2);
  const [filename, setFilename] = useState(defaultFilename || 'translations');
  const [previewLang, setPreviewLang] = useState(languages[0] || 'en');
  const [copied, setCopied] = useState(false);

  const nestedConflicts = useMemo(
    () => (nested ? detectNestedKeyConflicts(items.map(i => i.key)) : []),
    [items, nested]
  );

  const handleSelectTab = (tab: ExportFormat) => {
    setActiveTab(tab);
    try {
      localStorage.setItem('jsonlink_last_export_format', tab);
    } catch {
      // ignore localStorage errors
    }
  };

  // Sync defaultFilename when changed or modal opened
  React.useEffect(() => {
    if (defaultFilename) {
      setFilename(defaultFilename);
    }
  }, [defaultFilename, open]);

  // Live preview text for code-based formats
  const previewText = useMemo(() => {
    const sampleItems = items.slice(0, 10);

    if (activeTab === 'vite-starter') {
      const sampleKey = sampleItems[0]?.key || 'app.title';
      return `// 1. Drop into any React component:\n` +
        `import { useTranslation } from './locales/i18n';\n` +
        `import { JsonLinkDevtools } from './locales/devtools';\n\n` +
        `export function App() {\n` +
        `  const { t, language, setLanguage, languages } = useTranslation();\n\n` +
        `  return (\n` +
        `    <div>\n` +
        `      <h1>{t('${sampleKey}')}</h1>\n` +
        `      <select value={language} onChange={e => setLanguage(e.target.value as any)}>\n` +
        `        {languages.map(lang => (\n` +
        `          <option key={lang} value={lang}>{lang.toUpperCase()}</option>\n` +
        `        ))}\n` +
        `      </select>\n\n` +
        `      {/* Live In-App Devtools Drawer (DEV mode only) */}\n` +
        `      {import.meta.env.DEV && <JsonLinkDevtools />}\n` +
        `    </div>\n` +
        `  );\n` +
        `}`;
    }

    if (activeTab === 'json-combined') {
      const combined: Record<string, any> = {};
      for (const lang of languages) {
        combined[lang] = generateLanguageJsonData(sampleItems, lang, nested);
      }
      return JSON.stringify(combined, null, indent);
    }

    if (activeTab === 'json-zip') {
      const langData = generateLanguageJsonData(sampleItems, previewLang, nested);
      return JSON.stringify(langData, null, indent);
    }

    if (activeTab === 'yaml-zip') {
      const data = generateLanguageJsonData(sampleItems, previewLang, nested);
      return objectToYaml(data);
    }

    if (activeTab === 'android-xml') {
      const safeKey = sampleItems[0]?.key.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase() || 'example_key';
      const safeVal = (sampleItems[0]?.[previewLang] || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
      return `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <string name="${safeKey}">${safeVal}</string>\n    <!-- ... -->\n</resources>`;
    }

    if (activeTab === 'ios-strings') {
      const k = sampleItems[0]?.key || 'example.key';
      const v = sampleItems[0]?.[previewLang] || '';
      return `/* Localizable.strings (${previewLang}) */\n"${k}" = "${v}";\n/* ... */`;
    }

    if (activeTab === 'arb-zip') {
      const arbData = generateArbData(sampleItems, previewLang);
      return JSON.stringify(arbData, null, indent);
    }

    if (activeTab === 'typescript-dts') {
      const keysUnion = sampleItems.map(i => `  | ${JSON.stringify(i.key)}`).join('\n');
      return `export type TranslationKey =\n${keysUnion}\n  | ...;\n\nexport type SupportedLanguage = ${languages.map(l => JSON.stringify(l)).join(' | ')};`;
    }

    if (activeTab === 'xliff-zip') {
      return generateXliff(sampleItems, previewLang, languages[0] || 'en');
    }

    if (activeTab === 'gettext-po') {
      return generatePo(sampleItems, previewLang, languages[0] || 'en');
    }

    if (activeTab === 'project-bundle') {
      return `Complete Multi-Framework Bundle:\n\n` +
        `├── web-locales/ (${languages.map(l => `${l}.json`).join(', ')})\n` +
        `├── flutter-l10n/ (${languages.map(l => `app_${l}.arb`).join(', ')})\n` +
        `├── ios-strings/ (${languages.map(l => `${l}.lproj/Localizable.strings`).join(', ')})\n` +
        `├── android-res/ (${languages.map(l => l === 'en' ? 'values/strings.xml' : `values-${l}/strings.xml`).join(', ')})\n` +
        `└── translations.d.ts (TypeScript definitions)`;
    }

    return '';
  }, [items, previewLang, nested, indent, activeTab, languages]);

  const handleExport = async () => {
    const options: ExportOptions = {
      format: activeTab,
      nested,
      indent,
      includeMissing: true,
      filename,
    };

    if (activeTab === 'vite-starter') {
      await exportToViteStarterZip(items, languages, options, `${filename}_vite_starter.zip`);
    } else if (activeTab === 'project-bundle') {
      await exportAllAsProjectBundle(items, languages, options, 'all-in-one', `${filename}_all_locales_bundle.zip`);
    } else if (activeTab === 'excel') {
      await exportToExcel(items, languages, `${filename}.xlsx`);
    } else if (activeTab === 'csv') {
      exportToCsv(items, languages, `${filename}.csv`);
    } else if (activeTab === 'json-zip') {
      await exportToJsonZip(items, languages, options, `${filename}_json.zip`);
    } else if (activeTab === 'json-combined') {
      exportToCombinedJson(items, languages, options, `${filename}.json`);
    } else if (activeTab === 'yaml-zip') {
      await exportToYamlZip(items, languages, options, `${filename}_yaml.zip`);
    } else if (activeTab === 'android-xml') {
      await exportToAndroidXmlZip(items, languages, `${filename}_android.zip`);
    } else if (activeTab === 'ios-strings') {
      await exportToIosStringsZip(items, languages, `${filename}_ios.zip`);
    } else if (activeTab === 'arb-zip') {
      await exportToArbZip(items, languages, `${filename}_flutter_arb.zip`);
    } else if (activeTab === 'typescript-dts') {
      exportToTypeScriptDts(items, languages, `${filename}.d.ts`);
    } else if (activeTab === 'xliff-zip') {
      await exportToXliffZip(items, languages, languages[0] || 'en', `${filename}_xliff.zip`);
    } else if (activeTab === 'gettext-po') {
      await exportToPoZip(items, languages, languages[0] || 'en', `${filename}_po.zip`);
    }

    onOpenChange(false);
  };

  const handleCopyPreview = () => {
    navigator.clipboard.writeText(previewText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const formatButtons: {
    id: ExportFormat;
    label: string;
    shortLabel: string;
    category: 'bundles' | 'platform' | 'data';
    isRecommended?: boolean;
    icon: React.ReactNode;
  }[] = [
      { id: 'vite-starter', label: 'Vite Starter (React)', shortLabel: 'Vite Starter', category: 'bundles', isRecommended: true, icon: <Zap className="size-3.5 text-amber-500 shrink-0" /> },
      { id: 'project-bundle', label: 'Full Bundle (ZIP)', shortLabel: 'Full Bundle', category: 'bundles', isRecommended: true, icon: <Package className="size-3.5 text-indigo-500 shrink-0" /> },
      { id: 'json-zip', label: 'JSON (ZIP)', shortLabel: 'JSON (ZIP)', category: 'bundles', icon: <Archive className="size-3.5 text-amber-500 shrink-0" /> },
      { id: 'json-combined', label: 'Single JSON', shortLabel: 'Single JSON', category: 'bundles', icon: <FileText className="size-3.5 text-purple-500 shrink-0" /> },
      { id: 'arb-zip', label: 'Flutter ARB (.arb)', shortLabel: 'Flutter ARB', category: 'platform', isRecommended: true, icon: <Code2 className="size-3.5 text-cyan-500 shrink-0" /> },
      { id: 'xliff-zip', label: 'XLIFF 1.2 (.xlf)', shortLabel: 'XLIFF', category: 'platform', icon: <FileText className="size-3.5 text-orange-500 shrink-0" /> },
      { id: 'gettext-po', label: 'GNU gettext (.po)', shortLabel: 'GNU gettext', category: 'platform', icon: <FileText className="size-3.5 text-teal-500 shrink-0" /> },
      { id: 'android-xml', label: 'Android (strings.xml)', shortLabel: 'Android XML', category: 'platform', icon: <Smartphone className="size-3.5 text-emerald-500 shrink-0" /> },
      { id: 'ios-strings', label: 'iOS (.strings)', shortLabel: 'iOS Strings', category: 'platform', icon: <Smartphone className="size-3.5 text-sky-500 shrink-0" /> },
      { id: 'typescript-dts', label: 'TypeScript (.d.ts)', shortLabel: 'TypeScript', category: 'platform', icon: <Code2 className="size-3.5 text-blue-600 shrink-0" /> },
      { id: 'excel', label: 'Excel (.xlsx)', shortLabel: 'Excel (.xlsx)', category: 'data', isRecommended: true, icon: <FileSpreadsheet className="size-3.5 text-emerald-600 shrink-0" /> },
      { id: 'csv', label: 'CSV (.csv)', shortLabel: 'CSV (.csv)', category: 'data', icon: <FileText className="size-3.5 text-blue-500 shrink-0" /> },
      { id: 'yaml-zip', label: 'YAML (.yaml)', shortLabel: 'YAML (.yaml)', category: 'data', icon: <Layers className="size-3.5 text-rose-500 shrink-0" /> },
    ];

  const categories: { id: 'all' | 'bundles' | 'platform' | 'data'; label: string; count: number }[] = [
    { id: 'all', label: 'All Formats', count: formatButtons.length },
    { id: 'bundles', label: 'App Bundles', count: formatButtons.filter(f => f.category === 'bundles').length },
    { id: 'platform', label: 'Mobile & Platform', count: formatButtons.filter(f => f.category === 'platform').length },
    { id: 'data', label: 'Data & Sheets', count: formatButtons.filter(f => f.category === 'data').length },
  ];

  const visibleFormats = selectedCategory === 'all'
    ? formatButtons
    : formatButtons.filter(f => f.category === selectedCategory);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-foreground">Export Translations</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
            Export across Web, Mobile (Android/iOS), Flutter, Rails, and Developer types.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4 text-xs">
          {/* Category Filter Tabs (2x2 grid on mobile so Data & Sheets is never pushed offscreen) */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1 sm:gap-1.5 border-b border-border pb-2.5">
            {categories.map(cat => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer text-center sm:text-left ${selectedCategory === cat.id
                  ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/60 bg-muted/30 sm:bg-transparent'
                  }`}
              >
                <span>{cat.label}</span>
                <span className={`text-[10px] px-1 py-0.2 rounded-full font-semibold ${selectedCategory === cat.id
                  ? 'bg-primary-foreground/20 text-primary-foreground'
                  : 'bg-muted text-muted-foreground'
                  }`}>
                  {cat.count}
                </span>
              </button>
            ))}
          </div>

          {/* Format Selector Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 sm:gap-2 my-1.5 sm:my-2">
            {visibleFormats.map(fmt => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => handleSelectTab(fmt.id)}
                className={`relative flex items-center justify-between gap-1.5 p-2 rounded-lg border text-xs cursor-pointer transition-all text-left ${activeTab === fmt.id
                  ? 'border-primary bg-primary/10 text-primary font-semibold shadow-2xs'
                  : 'border-border hover:bg-muted/50 text-foreground'
                  }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {fmt.icon}
                  <span className="leading-tight break-words text-[11px] truncate">{fmt.label}</span>
                </div>
                {fmt.isRecommended && (
                  <span className="text-[9px] px-1 py-0.2 rounded font-semibold bg-primary/15 text-primary shrink-0">
                    Rec
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Description Banner per Format */}
          <div className="p-2.5 sm:p-3 rounded-lg bg-muted/40 border border-border text-xs">
            {activeTab === 'vite-starter' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <Zap className="size-3.5 text-amber-500 shrink-0" />
                    React + Vite i18n Starter Kit (Export-Ready ZIP)
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[9px] px-1.5 py-0.5 rounded font-mono bg-primary/15 text-primary font-bold">
                      Recommended for Web
                    </span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded font-mono bg-muted text-muted-foreground border border-border/60">
                      Tested Stack: React 19.0.0 • Vite 6.0.0 • TypeScript 5.7.2
                    </span>
                  </div>
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  Export-ready kit containing your exported locales, autogenerated <code className="font-mono">translations.d.ts</code>, an ultra-lightweight client loader (<code className="font-mono">i18n.ts</code>, ~120 lines, 0 dependencies), and the official AI Skill (<code className="font-mono">.agents/skills/</code>) bundled in the ZIP.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border/50 text-[11px]">
                  <div className="bg-background/80 border border-border/80 rounded-md p-2">
                    <strong className="text-foreground block mb-0.5">Option A: Drop Into Existing Project</strong>
                    <span className="text-muted-foreground">Copy <code className="font-mono text-primary font-semibold">src/locales/</code> into your project + 3 lines of loader code. Zero lock-in.</span>
                  </div>
                  <div className="bg-background/80 border border-border/80 rounded-md p-2">
                    <strong className="text-foreground block mb-0.5">Option B: Standalone Starter Repo</strong>
                    <span className="text-muted-foreground">Extract zip and run <code className="font-mono text-primary font-semibold">npm i &amp;&amp; npm run dev</code> for a real-time localized app demo.</span>
                  </div>
                </div>
                <div className="flex items-start gap-2 p-2 rounded-md bg-background/80 border border-border/80 text-[11px] leading-relaxed">
                  <div className="flex items-center gap-1 font-semibold text-foreground shrink-0 mt-0.5">
                    <Zap className="size-3.5 text-amber-500 shrink-0" />
                    <span>Live Devtools:</span>
                  </div>
                  <span className="text-muted-foreground">
                    Includes <code className="font-mono text-primary font-semibold">&lt;JsonLinkDevtools /&gt;</code> drawer for in-browser key search, live in-memory tweaks, and 1-click Download / Copy JSON.
                  </span>
                </div>
              </div>
            )}
            {activeTab === 'project-bundle' && (
              <p className="text-muted-foreground flex items-center gap-1.5 flex-wrap">
                <Zap className="size-3.5 text-amber-500 shrink-0" />
                <strong>One-Click Project Bundle</strong>: Generates an organized <code className="font-mono">.zip</code> containing pre-structured directories for Web (<code className="font-mono">web-locales/</code>), Flutter (<code className="font-mono">flutter-l10n/</code>), iOS (<code className="font-mono">ios-strings/</code>), Android (<code className="font-mono">android-res/</code>), and TypeScript declarations.
              </p>
            )}
            {activeTab === 'excel' && (
              <p className="text-muted-foreground">
                Multi-column spreadsheet with columns for Key and languages ({languages.join(', ')}). Formatted with styled header and auto column width.
              </p>
            )}
            {activeTab === 'csv' && (
              <p className="text-muted-foreground">
                Comma-Separated Values embedded with UTF-8 BOM so Myanmar Unicode never turns into question marks in Excel or Google Sheets.
              </p>
            )}
            {activeTab === 'json-zip' && (
              <p className="text-muted-foreground">
                Creates a <code className="font-mono">.zip</code> containing individual JSON files: {languages.map(l => `${l}.json`).join(', ')}.
              </p>
            )}
            {activeTab === 'json-combined' && (
              <p className="text-muted-foreground">
                Combines all languages into a single unified JSON object (e.g. <code className="font-mono">{`{ "en": {...}, "my": {...} }`}</code>).
              </p>
            )}
            {activeTab === 'yaml-zip' && (
              <p className="text-muted-foreground">
                Export YAML files (<code className="font-mono">en.yaml</code>, <code className="font-mono">my.yaml</code>) for Flutter, Ruby on Rails, or Symfony.
              </p>
            )}
            {activeTab === 'android-xml' && (
              <p className="text-muted-foreground">
                Creates Android-ready folder structure (<code className="font-mono">res/values/strings.xml</code>, <code className="font-mono">res/values-my/strings.xml</code>) with XML-escaped entities.
              </p>
            )}
            {activeTab === 'ios-strings' && (
              <p className="text-muted-foreground">
                Creates Apple Xcode localization folders (<code className="font-mono">en.lproj/Localizable.strings</code>, <code className="font-mono">my.lproj/Localizable.strings</code>).
              </p>
            )}
            {activeTab === 'arb-zip' && (
              <p className="text-muted-foreground">
                Flutter Application Resource Bundle (<code className="font-mono">app_en.arb</code>, <code className="font-mono">app_my.arb</code>) with <code className="font-mono">@@locale</code> and <code className="font-mono">@key</code> descriptions.
              </p>
            )}
            {activeTab === 'typescript-dts' && (
              <p className="text-muted-foreground">
                Generates strongly-typed TypeScript definitions (<code className="font-mono">translations.d.ts</code>) for full compile-time autocomplete of all translation keys.
              </p>
            )}
          </div>

          {/* Options & Filename */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 border-t border-border pt-3 text-xs">
            <div className="flex flex-col gap-1">
              <label htmlFor="export-filename" className="font-semibold text-foreground">File Name:</label>
              <Input
                id="export-filename"
                value={filename}
                onChange={e => setFilename(e.target.value)}
                placeholder="translations"
                className="text-xs h-8"
              />
            </div>

            {(activeTab === 'json-zip' || activeTab === 'json-combined' || activeTab === 'yaml-zip' || activeTab === 'arb-zip') && (
              <div className="flex flex-col gap-1">
                <span className="font-semibold text-foreground">Structure & Indent:</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNested(false)}
                    className={`px-2 py-1 rounded border text-xs cursor-pointer transition-colors ${!nested ? 'bg-primary text-primary-foreground border-primary' : 'border-border hover:bg-accent'
                      }`}
                  >
                    Flat
                  </button>
                  <button
                    type="button"
                    onClick={() => setNested(true)}
                    className={`px-2 py-1 rounded border text-xs cursor-pointer transition-colors ${nested ? 'bg-primary text-primary-foreground border-primary' : 'border-border hover:bg-accent'
                      }`}
                  >
                    Nested
                  </button>
                  <div className="flex items-center gap-1 ml-auto">
                    <span className="text-muted-foreground text-[11px]">Indent:</span>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="bg-muted border border-border rounded px-2 py-0.5 text-xs cursor-pointer flex items-center gap-1 hover:bg-accent">
                          {indent} sp
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-24">
                        <DropdownMenuItem onClick={() => setIndent(2)} className="text-xs cursor-pointer">
                          2 spaces
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setIndent(4)} className="text-xs cursor-pointer">
                          4 spaces
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Nested Export Conflict Warning */}
          {nested &&
            (activeTab === 'json-zip' || activeTab === 'json-combined' || activeTab === 'yaml-zip') &&
            nestedConflicts.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-semibold text-amber-900 dark:text-amber-200">
                        Nested key conflict warning ({nestedConflicts.length})
                      </div>
                      <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                        Nested export cannot store both a string value and child keys at the same
                        path. Switch to Flat or rename the parent key to avoid losing values.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setNested(false)}
                    className="h-7 px-2 text-[11px] shrink-0 border-amber-500/40 text-amber-900 dark:text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                  >
                    Switch to Flat
                  </Button>
                </div>

                <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                  {nestedConflicts.map(conflict => (
                    <div
                      key={conflict.parentKey}
                      className="text-[11px] font-mono bg-background/80 border border-amber-500/30 rounded px-2 py-1 text-foreground"
                    >
                      <span className="font-semibold">{conflict.parentKey}</span>{' '}
                      <span className="text-muted-foreground font-sans">conflicts with</span>{' '}
                      <span>{conflict.childKeys.join(', ')}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          {/* Live Code Preview */}
          {previewText && (
            <div className="flex flex-col gap-1 border-t border-border pt-2.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-muted-foreground">Preview</span>
                  {(activeTab === 'json-zip' || activeTab === 'yaml-zip' || activeTab === 'android-xml' || activeTab === 'ios-strings' || activeTab === 'arb-zip') && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="bg-muted border border-border rounded px-2 py-0.5 text-xs font-mono uppercase cursor-pointer flex items-center gap-1 hover:bg-accent">
                          {previewLang}
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-28">
                        {languages.map(l => (
                          <DropdownMenuItem
                            key={l}
                            onClick={() => setPreviewLang(l)}
                            className="text-xs font-mono uppercase cursor-pointer"
                          >
                            {l}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                  <span className="text-[10px] text-muted-foreground">(Sample)</span>
                </div>

                <button
                  type="button"
                  onClick={handleCopyPreview}
                  className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="size-3 text-emerald-500" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              <pre className="p-2 sm:p-2.5 bg-muted/60 border border-border rounded-lg text-[10.5px] sm:text-[11px] font-mono max-h-24 sm:max-h-32 overflow-y-auto leading-tight text-foreground select-all">
                {previewText}
              </pre>
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="flex-1 sm:flex-none text-xs h-8 cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleExport}
            className="flex-1 sm:flex-none gap-1.5 text-xs h-8 shadow-xs font-semibold cursor-pointer"
          >
            <Download className="size-3.5" />
            <span>Download {activeTab === 'typescript-dts' ? 'TYPESCRIPT' : activeTab === 'vite-starter' ? 'VITE STARTER (ZIP)' : activeTab.replace('-', ' ').toUpperCase()}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
