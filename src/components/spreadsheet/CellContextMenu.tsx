import { RowStatus, TranslationItem } from '@/types';
import { ContextMenuState } from './types';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { isZawgyi, unicodeToZawgyi } from '@/lib/myanmarFont';
import {
  Pencil,
  Copy,
  ClipboardPaste,
  Eraser,
  Undo2,
  Sparkles,
  Code2,
  AlertTriangle,
  Type,
  CheckCircle2,
  AlertCircle,
  ClipboardCopy,
  Layers,
  Trash2,
} from 'lucide-react';

export interface CellContextMenuProps {
  contextMenu: ContextMenuState | null;
  handleConvertCellZawgyiToUnicode: (key: string, lang: string) => void;
  handleCopyText: (text: string, label: string) => void;
  handleInternalUpdateCell: (key: string, lang: string, value: string) => void;
  handlePasteFromClipboard: (targetKey: string, targetField: string) => Promise<void>;
  handleRevertCell: (key: string, lang: string) => void;
  handleStartEdit: (key: string, field: string, currentValue: string) => void;
  items: TranslationItem[];
  onDeleteRow: (key: string) => void;
  onDuplicateRow: ((item: TranslationItem) => void) | undefined;
  onOpenAiTranslate: ((targetLang?: string, targetKey?: string, targetKeys?: string[]) => void) | undefined;
  onUpdateRowStatus: ((key: string, status: RowStatus) => void) | undefined;
  previousValues: Record<string, Record<string, string>>;
  setContextMenu: React.Dispatch<React.SetStateAction<ContextMenuState | null>>;
  setCopiedNotification: React.Dispatch<React.SetStateAction<string | null>>;
  setIcuBuilderTarget: React.Dispatch<React.SetStateAction<{ key: string; field: string; initialValue: string; } | null>>;
}

/** Cell Right-Click Context Menu (Custom DropdownMenu Component) */
export function CellContextMenu({
  contextMenu,
  handleConvertCellZawgyiToUnicode,
  handleCopyText,
  handleInternalUpdateCell,
  handlePasteFromClipboard,
  handleRevertCell,
  handleStartEdit,
  items,
  onDeleteRow,
  onDuplicateRow,
  onOpenAiTranslate,
  onUpdateRowStatus,
  previousValues,
  setContextMenu,
  setCopiedNotification,
  setIcuBuilderTarget,
}: CellContextMenuProps) {
  return (
    <>
      {contextMenu && (
        <DropdownMenu
          open={!!contextMenu}
          onOpenChange={(open) => {
            if (!open) setContextMenu(null);
          }}
        >
          <DropdownMenuTrigger asChild>
            <div
              style={{
                position: 'fixed',
                left: `${contextMenu.x}px`,
                top: `${contextMenu.y}px`,
                width: 1,
                height: 1,
                pointerEvents: 'none',
                visibility: 'hidden',
              }}
              tabIndex={-1}
              aria-hidden="true"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            side="bottom"
            sideOffset={2}
            className="w-56 shadow-2xl"
          >
            {(() => {
              const currentItem = items.find(i => i.key === contextMenu.key);
              if (!currentItem) return null;

              const isKeyField = contextMenu.field === 'key';
              const isDescField = contextMenu.field === 'description';
              const isLangField = !isKeyField && !isDescField;
              const cellValue = isKeyField
                ? currentItem.key
                : isDescField
                  ? currentItem.description || ''
                  : currentItem[contextMenu.field] || '';
              const hasVal = Boolean(cellValue);
              const isMyanmar = contextMenu.field === 'my';
              const isZawgyiValue = hasVal && isZawgyi(cellValue);
              const prevVal = !isKeyField && !isDescField
                ? previousValues[contextMenu.key]?.[contextMenu.field]
                : undefined;
              const hasPrevious = prevVal !== undefined && prevVal !== cellValue;

              return (
                <>
                  {/* Context Header */}
                  <DropdownMenuLabel className="font-mono text-xs flex items-center justify-between gap-2">
                    <span className="truncate">{currentItem.key}</span>
                    <span className="text-xs font-sans px-1.5 py-0.5 rounded bg-muted text-muted-foreground uppercase shrink-0">
                      {contextMenu.field}
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />

                  {/* Edit Cell */}
                  <DropdownMenuItem
                    onClick={() => handleStartEdit(currentItem.key, contextMenu.field, cellValue)}
                    className="gap-2 cursor-pointer text-xs"
                  >
                    <Pencil className="size-3.5" />
                    <span>Edit Cell</span>
                  </DropdownMenuItem>

                  {/* Copy & Paste */}
                  <DropdownMenuItem
                    onClick={() => handleCopyText(cellValue, isKeyField ? 'key name' : `${contextMenu.field} value`)}
                    className="gap-2 cursor-pointer text-xs"
                    disabled={!cellValue}
                  >
                    <Copy className="size-3.5" />
                    <span>Copy Cell Value</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => handlePasteFromClipboard(currentItem.key, contextMenu.field)}
                    className="gap-2 cursor-pointer text-xs"
                  >
                    <ClipboardPaste className="size-3.5" />
                    <span>Paste into Cell</span>
                  </DropdownMenuItem>

                  {/* Clear Cell (if language or description) */}
                  {!isKeyField && (
                    <DropdownMenuItem
                      onClick={() => handleInternalUpdateCell(currentItem.key, contextMenu.field, '')}
                      className="gap-2 cursor-pointer text-xs"
                      disabled={!cellValue}
                    >
                      <Eraser className="size-3.5" />
                      <span>Clear Cell</span>
                    </DropdownMenuItem>
                  )}

                  {/* 1-Click Revert (if previous value exists) */}
                  {hasPrevious && (
                    <DropdownMenuItem
                      onClick={() => handleRevertCell(currentItem.key, contextMenu.field)}
                      className="gap-2 cursor-pointer text-xs"
                    >
                      <Undo2 className="size-3.5" />
                      <span>Revert to Previous</span>
                    </DropdownMenuItem>
                  )}

                  {/* AI Translation & Myanmar Font actions for language cells */}
                  {isLangField && (
                    <>
                      <DropdownMenuSeparator />
                      {onOpenAiTranslate && (
                        <DropdownMenuItem
                          onClick={() => onOpenAiTranslate(contextMenu.field, currentItem.key)}
                          className="gap-2 cursor-pointer text-xs"
                        >
                          <Sparkles className="size-3.5" />
                          <span>Translate with AI ({contextMenu.field.toUpperCase()})</span>
                        </DropdownMenuItem>
                      )}

                      <DropdownMenuItem
                        onClick={() => {
                          setIcuBuilderTarget({
                            key: currentItem.key,
                            field: contextMenu.field,
                            initialValue: cellValue,
                          });
                          setContextMenu(null);
                        }}
                        className="gap-2 cursor-pointer text-xs"
                      >
                        <Code2 className="size-3.5 text-primary" />
                        <span>Build ICU Message...</span>
                      </DropdownMenuItem>

                      {(isMyanmar || isZawgyiValue) && (
                        <>
                          <DropdownMenuItem
                            onClick={() => handleConvertCellZawgyiToUnicode(currentItem.key, contextMenu.field)}
                            className="gap-2 cursor-pointer text-xs"
                            disabled={!cellValue}
                          >
                            <AlertTriangle className="size-3.5" />
                            <span>Convert Zawgyi → Unicode</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => {
                              if (cellValue) {
                                handleInternalUpdateCell(
                                  currentItem.key,
                                  contextMenu.field,
                                  unicodeToZawgyi(cellValue)
                                );
                                setCopiedNotification('Converted cell to Zawgyi');
                                setTimeout(() => setCopiedNotification(null), 1500);
                              }
                            }}
                            className="gap-2 cursor-pointer text-xs"
                            disabled={!cellValue}
                          >
                            <Type className="size-3.5" />
                            <span>Convert Unicode → Zawgyi</span>
                          </DropdownMenuItem>
                        </>
                      )}
                    </>
                  )}

                  {/* Row Management Separator */}
                  <DropdownMenuSeparator />

                  {/* Row Review Status */}
                  {onUpdateRowStatus && (
                    <>
                      {currentItem.status !== 'approved' && (
                        <DropdownMenuItem
                          onClick={() => onUpdateRowStatus(currentItem.key, 'approved')}
                          className="gap-2 cursor-pointer text-xs font-medium text-emerald-600 dark:text-emerald-400 focus:text-emerald-600 focus:bg-emerald-500/10"
                        >
                          <CheckCircle2 className="size-3.5" />
                          <span>Mark Row as Approved</span>
                        </DropdownMenuItem>
                      )}
                      {currentItem.status !== 'needs-review' && (
                        <DropdownMenuItem
                          onClick={() => onUpdateRowStatus(currentItem.key, 'needs-review')}
                          className="gap-2 cursor-pointer text-xs font-medium text-amber-600 dark:text-amber-400 focus:text-amber-600 focus:bg-amber-500/10"
                        >
                          <AlertCircle className="size-3.5" />
                          <span>Mark Row for Review</span>
                        </DropdownMenuItem>
                      )}
                    </>
                  )}

                  {/* Row duplication and key copy */}
                  <DropdownMenuItem
                    onClick={() => handleCopyText(currentItem.key, 'key name')}
                    className="gap-2 cursor-pointer text-xs"
                  >
                    <ClipboardCopy className="size-3.5" />
                    <span>Copy Key Name</span>
                  </DropdownMenuItem>
                  {onDuplicateRow && (
                    <DropdownMenuItem
                      onClick={() => onDuplicateRow(currentItem)}
                      className="gap-2 cursor-pointer text-xs"
                    >
                      <Layers className="size-3.5" />
                      <span>Duplicate Row</span>
                    </DropdownMenuItem>
                  )}

                  {/* Delete Row */}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => onDeleteRow(currentItem.key)}
                    className="gap-2 text-destructive focus:text-destructive cursor-pointer text-xs font-medium"
                  >
                    <Trash2 className="size-3.5" />
                    <span>Delete Row</span>
                  </DropdownMenuItem>
                </>
              );
            })()}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
}
