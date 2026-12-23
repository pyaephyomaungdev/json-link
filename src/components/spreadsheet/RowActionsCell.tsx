import { RowStatus, TranslationItem } from '@/types';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import {
  MoreHorizontal,
  CheckCircle2,
  AlertCircle,
  Type,
  ExternalLink,
  Sparkles,
  Copy,
  CopyCheck,
  Layers,
  Eraser,
  Trash2,
} from 'lucide-react';

export interface RowActionsCellProps {
  MENU_COL_WIDTH: 56;
  handleBulkAiTranslate: () => void;
  handleBulkApprove: () => void;
  handleBulkNeedsReview: () => void;
  handleCopyText: (text: string, label: string) => void;
  handleInternalUpdateCell: (key: string, lang: string, value: string) => void;
  isRowSelected: boolean;
  item: TranslationItem;
  languages: string[];
  onDeleteRow: (key: string) => void;
  onDuplicateRow: ((item: TranslationItem) => void) | undefined;
  onOpenAiTranslate: ((targetLang?: string, targetKey?: string, targetKeys?: string[]) => void) | undefined;
  onUpdateContextUrl: ((key: string, contextUrl?: string) => void) | undefined;
  onUpdateMaxLength: ((key: string, maxLength?: number) => void) | undefined;
  onUpdateRowStatus: ((key: string, status: RowStatus) => void) | undefined;
  rowNumber: number;
  selectedRowKeys: Set<string>;
  setContextUrlEdit: React.Dispatch<React.SetStateAction<{ key: string; value: string; error?: string; } | null>>;
  setMaxLengthEdit: React.Dispatch<React.SetStateAction<{ key: string; value: string; } | null>>;
}

/** Custom Row Actions Dropdown Menu (Frozen on Right) */
export function RowActionsCell({
  MENU_COL_WIDTH,
  handleBulkAiTranslate,
  handleBulkApprove,
  handleBulkNeedsReview,
  handleCopyText,
  handleInternalUpdateCell,
  isRowSelected,
  item,
  languages,
  onDeleteRow,
  onDuplicateRow,
  onOpenAiTranslate,
  onUpdateContextUrl,
  onUpdateMaxLength,
  onUpdateRowStatus,
  rowNumber,
  selectedRowKeys,
  setContextUrlEdit,
  setMaxLengthEdit,
}: RowActionsCellProps) {
  return (
    <td
      aria-label={`Row actions for row ${rowNumber}`}
      style={{ width: MENU_COL_WIDTH, minWidth: MENU_COL_WIDTH, right: 0 }}
      className={`py-1 px-1 text-center border-b border-l border-border ${isRowSelected
          ? 'bg-primary/10 dark:bg-primary/20 group-hover:bg-primary/15 dark:group-hover:bg-primary/25'
          : 'bg-card group-hover:bg-muted'
        } sticky right-0 z-20 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)] dark:shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.5)] transition-colors`}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Row actions for key ${item.key}`}
            title={`Row actions for key ${item.key}`}
            className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <MoreHorizontal className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel className="font-mono text-xs truncate">
            {item.key}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {selectedRowKeys.size > 1 && selectedRowKeys.has(item.key) ? (
            <>
              <DropdownMenuItem
                onClick={handleBulkApprove}
                className="gap-2 cursor-pointer text-xs font-medium text-emerald-600 dark:text-emerald-400 focus:text-emerald-600 focus:bg-emerald-500/10"
              >
                <CheckCircle2 className="size-3.5" />
                Approve Selected ({selectedRowKeys.size})
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={handleBulkNeedsReview}
                className="gap-2 cursor-pointer text-xs font-medium text-amber-600 dark:text-amber-400 focus:text-amber-600 focus:bg-amber-500/10"
              >
                <AlertCircle className="size-3.5" />
                Mark Needs Review ({selectedRowKeys.size})
              </DropdownMenuItem>
              {onUpdateMaxLength && (
            <DropdownMenuItem
              onClick={() =>
                setMaxLengthEdit({
                  key: item.key,
                  value: typeof item.maxLength === 'number' && item.maxLength > 0 ? String(item.maxLength) : '',
                })
              }
              className="gap-2 cursor-pointer text-xs"
            >
              <Type className="size-3.5 text-muted-foreground" />
              {typeof item.maxLength === 'number' && item.maxLength > 0
                ? `Max Length (${item.maxLength})`
                : 'Set Max Length'}
            </DropdownMenuItem>
          )}
          {onUpdateContextUrl && (
            <DropdownMenuItem
              onClick={() =>
                setContextUrlEdit({
                  key: item.key,
                  value: item.contextUrl || '',
                })
              }
              className="gap-2 cursor-pointer text-xs"
            >
              <ExternalLink className="size-3.5 text-muted-foreground" />
              {item.contextUrl ? 'Edit Context Link' : 'Set Context Link'}
            </DropdownMenuItem>
          )}
          {onOpenAiTranslate && (
                <DropdownMenuItem
                  onClick={handleBulkAiTranslate}
                  className="gap-2 cursor-pointer text-xs"
                >
                  <Sparkles className="size-3.5 text-primary" />
                  AI Translate Selected ({selectedRowKeys.size})
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
            </>
          ) : (
            onUpdateRowStatus && (
              <>
                <DropdownMenuItem
                  onClick={() => onUpdateRowStatus(item.key, 'approved')}
                  className="gap-2 cursor-pointer text-xs font-medium text-emerald-600 dark:text-emerald-400 focus:text-emerald-600 focus:bg-emerald-500/10"
                >
                  <CheckCircle2 className="size-3.5" />
                  Mark as Approved
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => onUpdateRowStatus(item.key, 'needs-review')}
                  className="gap-2 cursor-pointer text-xs font-medium text-amber-600 dark:text-amber-400 focus:text-amber-600 focus:bg-amber-500/10"
                >
                  <AlertCircle className="size-3.5" />
                  Mark for Review
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )
          )}
          {onUpdateMaxLength && (
            <DropdownMenuItem
              onClick={() =>
                setMaxLengthEdit({
                  key: item.key,
                  value: typeof item.maxLength === 'number' && item.maxLength > 0 ? String(item.maxLength) : '',
                })
              }
              className="gap-2 cursor-pointer text-xs"
            >
              <Type className="size-3.5 text-muted-foreground" />
              {typeof item.maxLength === 'number' && item.maxLength > 0
                ? `Max Length (${item.maxLength})`
                : 'Set Max Length'}
            </DropdownMenuItem>
          )}
          {onUpdateContextUrl && (
            <DropdownMenuItem
              onClick={() =>
                setContextUrlEdit({
                  key: item.key,
                  value: item.contextUrl || '',
                })
              }
              className="gap-2 cursor-pointer text-xs"
            >
              <ExternalLink className="size-3.5 text-muted-foreground" />
              {item.contextUrl ? 'Edit Context Link' : 'Set Context Link'}
            </DropdownMenuItem>
          )}
          {onOpenAiTranslate && (
            <DropdownMenuItem
              onClick={() => onOpenAiTranslate(undefined, item.key)}
              className="gap-2 cursor-pointer text-xs"
            >
              <Sparkles className="size-3.5" />
              Translate with AI
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => handleCopyText(item.key, 'key name')}
            className="gap-2 cursor-pointer text-xs"
          >
            <Copy className="size-3.5" />
            Copy Key Name
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              const translations = languages
                .map(l => `${l.toUpperCase()}: ${item[l] || ''}`)
                .join('\n');
              handleCopyText(translations, 'all translations');
            }}
            className="gap-2 cursor-pointer text-xs"
          >
            <CopyCheck className="size-3.5" />
            Copy All Translations
          </DropdownMenuItem>
          {onDuplicateRow && (
            <DropdownMenuItem
              onClick={() => onDuplicateRow(item)}
              className="gap-2 cursor-pointer text-xs"
            >
              <Layers className="size-3.5" />
              Duplicate Row
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => {
              for (const l of languages) {
                handleInternalUpdateCell(item.key, l, '');
              }
            }}
            className="gap-2 cursor-pointer text-xs"
          >
            <Eraser className="size-3.5" />
            Clear Translations
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => onDeleteRow(item.key)}
            className="gap-2 text-destructive focus:text-destructive cursor-pointer text-xs"
          >
            <Trash2 className="size-3.5" />
            Delete Row
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </td>
  );
}
