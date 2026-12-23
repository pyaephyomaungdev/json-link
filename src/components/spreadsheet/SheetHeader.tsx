import { TranslationItem } from '@/types';
import { getColumnLetter } from './types';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Pin,
  ChevronDown,
  PinOff,
  FileText,
  Copy,
  X,
  AlertCircle,
  AlertTriangle,
  Pencil,
  Sparkles,
  Type,
  Download,
  CopyCheck,
  Trash2,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { exportSingleLanguageJson, exportSingleLanguageArb } from '@/lib/exporter';

export interface SheetHeaderProps {
  DESC_COL_WIDTH: number;
  KEY_COL_WIDTH: number;
  MENU_COL_WIDTH: 56;
  ROW_NUM_WIDTH: 70;
  columnWidths: Record<string, number>;
  exportItems: TranslationItem[];
  filterMissingLang: string | null | undefined;
  getFreezeLineClass: (isLast: boolean) => "border-r border-border shadow-[2px_0_4px_-1px_rgba(0,0,0,0.06)] dark:shadow-[2px_0_4px_-1px_rgba(0,0,0,0.3)]" | "border-r border-border";
  getLangColWidth: (lang: string) => number;
  handleConvertUnicodeToZawgyi: (lang: string) => void;
  handleConvertZawgyiToUnicode: (lang: string) => void;
  handleCopyText: (text: string, label: string) => void;
  handleStartRenameLanguage: (lang: string) => void;
  handleStartResize: (colId: string, currentWidth: number, e: React.MouseEvent) => void;
  handleToggleSelectAll: () => void;
  isKeyFrozen: boolean;
  isKeyLastFrozen: boolean;
  items: TranslationItem[];
  languages: string[];
  missingCountByLang: Record<string, number>;
  onDeleteLanguage: ((lang: string) => void) | undefined;
  onOpenAiTranslate: ((targetLang?: string, targetKey?: string, targetKeys?: string[]) => void) | undefined;
  onRenameLanguage: ((oldLang: string, newLang: string) => void) | undefined;
  onToggleFilterMissingLang: ((lang: string) => void) | undefined;
  safeFrozenCount: number;
  selectedRowKeys: Set<string>;
  setFrozenCount: React.Dispatch<React.SetStateAction<number>>;
  setLastSelectedRowKey: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedRowKeys: React.Dispatch<React.SetStateAction<Set<string>>>;
  setShowDescription: React.Dispatch<React.SetStateAction<boolean>>;
  showDescription: boolean;
  zawgyiStats: Record<string, { hasZawgyi: boolean; count: number; }>;
}

/** Top Column Headers */
export function SheetHeader({
  DESC_COL_WIDTH,
  KEY_COL_WIDTH,
  MENU_COL_WIDTH,
  ROW_NUM_WIDTH,
  columnWidths,
  exportItems,
  filterMissingLang,
  getFreezeLineClass,
  getLangColWidth,
  handleConvertUnicodeToZawgyi,
  handleConvertZawgyiToUnicode,
  handleCopyText,
  handleStartRenameLanguage,
  handleStartResize,
  handleToggleSelectAll,
  isKeyFrozen,
  isKeyLastFrozen,
  items,
  languages,
  missingCountByLang,
  onDeleteLanguage,
  onOpenAiTranslate,
  onRenameLanguage,
  onToggleFilterMissingLang,
  safeFrozenCount,
  selectedRowKeys,
  setFrozenCount,
  setLastSelectedRowKey,
  setSelectedRowKeys,
  setShowDescription,
  showDescription,
  zawgyiStats,
}: SheetHeaderProps) {
  return (
    <thead className="sticky top-0 z-40 shadow-xs">
      <tr className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
        {/* Row Number & Multi-Select Header */}
        <th
          scope="col"
          aria-label="Row selection header"
          style={{ width: ROW_NUM_WIDTH, minWidth: ROW_NUM_WIDTH, left: 0 }}
          className={`py-2.5 px-2 text-center bg-grid-header sticky top-0 left-0 z-50 select-none border-b border-border ${getFreezeLineClass(safeFrozenCount === 0)}`}
        >
          <div className="flex items-center justify-between px-0.5">
            <div
              role="presentation"
              className="p-1 -m-1 flex items-center justify-center"
            >
              <Checkbox
                checked={
                  items.length === 0
                    ? false
                    : selectedRowKeys.size === items.length
                      ? true
                      : selectedRowKeys.size > 0
                        ? 'indeterminate'
                        : false
                }
                onCheckedChange={handleToggleSelectAll}
                className="size-4 rounded-[3px] border-2 cursor-pointer transition-opacity"
                aria-label={selectedRowKeys.size === items.length ? 'Deselect all rows' : 'Select all rows'}
                title={selectedRowKeys.size === items.length ? 'Deselect all rows' : 'Select all rows'}
              />
            </div>
            <span className="text-[11px] text-muted-foreground font-mono font-semibold">#</span>
            <span className="w-2.5" />
          </div>
        </th>

        {/* Translation Key Header with Resize Handle */}
        <th
          style={{
            width: KEY_COL_WIDTH,
            minWidth: KEY_COL_WIDTH,
            left: isKeyFrozen ? ROW_NUM_WIDTH : undefined,
          }}
          className={`py-2.5 px-3 bg-grid-header sticky top-0 ${isKeyFrozen ? 'z-45' : 'z-40'
            } border-b border-border relative group/header ${getFreezeLineClass(isKeyLastFrozen)}`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] font-bold text-primary bg-primary/10 px-1.5 py-0.2 rounded">
                A
              </span>
              <span className="font-bold text-foreground">Translation Key</span>
              {isKeyFrozen && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setFrozenCount(0);
                  }}
                  title="Key column is frozen. Click to unfreeze."
                  className="inline-flex items-center p-0.5 rounded hover:bg-muted text-primary cursor-pointer transition-colors"
                >
                  <Pin className="size-3 fill-primary/30 shrink-0" />
                </button>
              )}
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground text-xs font-mono cursor-pointer border border-border/70 bg-background shrink-0">
                  <span>KEY</span>
                  <ChevronDown className="size-3" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-52">
                <DropdownMenuLabel>Column: Key (A)</DropdownMenuLabel>
                <DropdownMenuItem
                  onClick={() => setFrozenCount(isKeyFrozen ? 0 : 1)}
                  className="gap-2 cursor-pointer text-xs"
                >
                  {isKeyFrozen ? (
                    <>
                      <PinOff className="size-3.5 text-muted-foreground" />
                      <span>Unfreeze Key Column</span>
                    </>
                  ) : (
                    <>
                      <Pin className="size-3.5 text-primary" />
                      <span>Freeze Key Column</span>
                    </>
                  )}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setShowDescription(!showDescription)}
                  className="gap-2 cursor-pointer text-xs"
                >
                  <FileText className="size-3.5 text-primary" />
                  <span>{showDescription ? 'Hide Context Column' : 'Show Context Column'}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => {
                    const allKeys = items.map(i => i.key).join('\n');
                    handleCopyText(allKeys, 'all key names');
                  }}
                  className="gap-2 cursor-pointer text-xs"
                >
                  <Copy className="size-3.5" />
                  <span>Copy All Key Names</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => {
                    const newFreeze = safeFrozenCount === 1 ? 0 : 1;
                    setFrozenCount(newFreeze);
                  }}
                  className="gap-2 cursor-pointer text-xs"
                >
                  <Pin className="size-3.5" />
                  <span>{safeFrozenCount >= 1 ? 'Unfreeze Key Column' : 'Freeze Key Column'}</span>
                </DropdownMenuItem>

                {selectedRowKeys.size > 0 && (
                  <DropdownMenuItem
                    onClick={() => {
                      setSelectedRowKeys(new Set());
                      setLastSelectedRowKey(null);
                    }}
                    className="gap-2 cursor-pointer text-xs text-muted-foreground"
                  >
                    <X className="size-3.5" />
                    <span>Deselect All ({selectedRowKeys.size})</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Resizable Divider Handle */}
          <button
            type="button"
            aria-label="Resize key column"
            onMouseDown={(e) => handleStartResize('key', KEY_COL_WIDTH, e)}
            className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-primary/60 active:bg-primary z-50 transition-colors bg-transparent border-0 p-0"
            title="Drag to resize column"
          />
        </th>

        {/* Context / Description Header with Resize Handle */}
        {showDescription && (
          <th
            style={{
              width: DESC_COL_WIDTH,
              minWidth: DESC_COL_WIDTH,
            }}
            className="py-2.5 px-3 bg-grid-header sticky top-0 z-40 border-b border-r border-border relative group/header"
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono text-[11px] font-bold text-primary bg-primary/10 px-1.5 py-0.2 rounded shrink-0">
                  B
                </span>
                <span className="font-bold text-foreground text-xs truncate">
                  Developer Context
                </span>
              </div>
              <button
                onClick={() => setShowDescription(false)}
                className="text-muted-foreground hover:text-foreground p-0.5 rounded hover:bg-muted cursor-pointer"
                title="Hide Developer Context column"
              >
                <X className="size-3" />
              </button>
            </div>

            {/* Resizable Divider Handle */}
            <button
              type="button"
              aria-label="Resize description column"
              onMouseDown={(e) => handleStartResize('description', DESC_COL_WIDTH, e)}
              className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-primary/60 active:bg-primary z-50 transition-colors bg-transparent border-0 p-0"
              title="Drag to resize column"
            />
          </th>
        )}

        {/* Language Column Headers with Resize Handle & Missing Keys Indicator */}
        {languages.map((lang, idx) => {
          const isLangFrozen = safeFrozenCount >= idx + 2;
          const isLangLastFrozen = safeFrozenCount === idx + 2;
          const descOffset = showDescription ? DESC_COL_WIDTH : 0;
          let prevLangsWidth = 0;
          for (let p = 0; p < idx; p++) {
            prevLangsWidth += getLangColWidth(languages[p]);
          }
          const langLeft = isLangFrozen
            ? ROW_NUM_WIDTH + (isKeyFrozen ? KEY_COL_WIDTH : 0) + descOffset + prevLangsWidth
            : undefined;
          const colLetter = getColumnLetter(showDescription ? idx + 2 : idx + 1);
          const currentWidth = getLangColWidth(lang);

          const missingCount = missingCountByLang[lang] ?? 0;

          return (
            <th
              key={lang}
              style={{
                width: columnWidths[lang],
                minWidth: currentWidth,
                left: langLeft,
              }}
              className={`py-2.5 px-3 bg-grid-header sticky top-0 ${isLangFrozen ? 'z-45' : 'z-40'
                } border-b border-border relative group/header ${getFreezeLineClass(isLangLastFrozen)}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono text-[11px] font-bold text-primary bg-primary/10 px-1.5 py-0.2 rounded shrink-0">
                    {colLetter}
                  </span>
                  <span
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (onRenameLanguage) {
                        handleStartRenameLanguage(lang);
                      }
                    }}
                    className="font-bold text-foreground tracking-wide shrink-0 cursor-pointer hover:underline"
                    title="Double-click to rename language"
                  >
                    {lang.toUpperCase()}
                  </span>
                  <span className="text-[11px] font-normal text-muted-foreground truncate">
                    {lang === 'my' ? '(မြန်မာ)' : lang === 'en' ? '(English)' : ''}
                  </span>

                  {/* Missing keys quick-filter badge */}
                  {(missingCount > 0 || filterMissingLang === lang) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onToggleFilterMissingLang) {
                          onToggleFilterMissingLang(lang);
                        }
                      }}
                      title={
                        filterMissingLang === lang
                          ? `Filtering missing keys in ${lang.toUpperCase()}. Click to clear filter.`
                          : `Click to filter ${missingCount} missing keys in ${lang.toUpperCase()}`
                      }
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold transition-colors cursor-pointer shrink-0 ${filterMissingLang === lang
                        ? 'bg-amber-500 text-white font-bold shadow-2xs'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 border border-amber-500/30'
                        }`}
                    >
                      <AlertCircle className="size-2.5 shrink-0" />
                      <span>{filterMissingLang === lang ? 'Filtering' : `${missingCount} missing`}</span>
                      {filterMissingLang === lang && <X className="size-2.5 ml-0.5" />}
                    </button>
                  )}

                  {/* Zawgyi font detected badge */}
                  {zawgyiStats[lang]?.hasZawgyi && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConvertZawgyiToUnicode(lang);
                      }}
                      title={`Zawgyi font detected (${zawgyiStats[lang].count} keys)! Click to convert to Unicode.`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold bg-amber-500/20 text-amber-800 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/30 cursor-pointer transition-colors shrink-0"
                    >
                      <AlertTriangle className="size-2.5" />
                      <span>Zawgyi ({zawgyiStats[lang].count})</span>
                    </button>
                  )}

                  {isLangFrozen && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setFrozenCount(idx + 1);
                      }}
                      title={`${lang.toUpperCase()} column is frozen. Click to unfreeze.`}
                      className="inline-flex items-center p-0.5 rounded hover:bg-muted text-primary cursor-pointer transition-colors"
                    >
                      <Pin className="size-3 fill-primary/30 shrink-0" />
                    </button>
                  )}
                </div>

                {/* Custom Column Header Actions Dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground text-xs font-mono cursor-pointer border border-border/70 bg-background shrink-0">
                      <span className="uppercase font-bold">{lang}</span>
                      <ChevronDown className="size-3" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel>Column: {lang.toUpperCase()}</DropdownMenuLabel>
                    {onRenameLanguage && (
                      <DropdownMenuItem
                        onClick={() => handleStartRenameLanguage(lang)}
                        className="gap-2 cursor-pointer text-xs"
                      >
                        <Pencil className="size-3.5 text-primary" />
                        <span>Rename column ({lang.toUpperCase()})</span>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      onClick={() => setFrozenCount(isLangFrozen ? idx + 1 : idx + 2)}
                      className="gap-2 cursor-pointer text-xs"
                    >
                      {isLangFrozen ? (
                        <>
                          <PinOff className="size-3.5 text-muted-foreground" />
                          <span>Unfreeze {lang.toUpperCase()} Column</span>
                        </>
                      ) : (
                        <>
                          <Pin className="size-3.5 text-primary" />
                          <span>Freeze up to {lang.toUpperCase()} Column</span>
                        </>
                      )}
                    </DropdownMenuItem>
                    {zawgyiStats[lang]?.hasZawgyi && (
                      <DropdownMenuItem
                        onClick={() => handleConvertZawgyiToUnicode(lang)}
                        className="gap-2 cursor-pointer text-xs font-semibold text-amber-600 dark:text-amber-400 focus:text-amber-500"
                      >
                        <Sparkles className="size-3.5 text-amber-500" />
                        <span>Convert Zawgyi → Unicode ({zawgyiStats[lang].count})</span>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      onClick={() => handleConvertUnicodeToZawgyi(lang)}
                      className="gap-2 cursor-pointer text-xs"
                    >
                      <Type className="size-3.5 text-muted-foreground" />
                      <span>Convert Unicode → Zawgyi</span>
                    </DropdownMenuItem>
                    {onOpenAiTranslate && (
                      <DropdownMenuItem
                        onClick={() => onOpenAiTranslate(lang)}
                        className="gap-2 cursor-pointer text-xs font-medium text-primary focus:text-primary"
                      >
                        <Sparkles className="size-3.5 text-primary" />
                        <span>Auto-Translate with AI</span>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => {
                        exportSingleLanguageJson(exportItems, lang, {
                          format: 'json-combined',
                          nested: false,
                          indent: 2,
                          includeMissing: true,
                        });
                      }}
                      className="gap-2 cursor-pointer text-xs"
                    >
                      <Download className="size-3.5" />
                      Download {lang}.json
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => exportSingleLanguageArb(exportItems, lang)}
                      className="gap-2 cursor-pointer text-xs"
                    >
                      <Download className="size-3.5" />
                      Download app_{lang.replace('-', '_')}.arb
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        const allVals = exportItems.map(i => i[lang] || '').join('\n');
                        handleCopyText(allVals, `all ${lang.toUpperCase()} values`);
                      }}
                      className="gap-2 cursor-pointer text-xs"
                    >
                      <CopyCheck className="size-3.5" />
                      Copy all {lang.toUpperCase()} text
                    </DropdownMenuItem>
                    {languages.length > 1 && onDeleteLanguage && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => onDeleteLanguage(lang)}
                          className="gap-2 text-destructive focus:text-destructive cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                          Remove {lang.toUpperCase()} column
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {/* Resizable Divider Handle */}
              <button
                type="button"
                aria-label={`Resize ${lang} column`}
                onMouseDown={(e) => handleStartResize(lang, currentWidth, e)}
                className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-primary/60 active:bg-primary z-50 transition-colors bg-transparent border-0 p-0"
                title="Drag to resize column"
              />
            </th>
          );
        })}

        {/* Action Column Header (Frozen on Right) */}
        <th
          scope="col"
          aria-label="Row actions"
          style={{ width: MENU_COL_WIDTH, minWidth: MENU_COL_WIDTH, right: 0 }}
          className="py-2.5 px-2 text-center bg-grid-header sticky top-0 right-0 z-50 select-none border-b border-l border-border shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)] dark:shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.5)]"
        >
          Menu
        </th>
      </tr>
    </thead>
  );
}
