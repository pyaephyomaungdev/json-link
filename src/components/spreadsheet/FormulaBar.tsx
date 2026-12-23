import { EditingCell, SelectedCell, getColumnLetter } from './types';
import { isRtlLanguage } from '@/data/languages';
import { FileText, Check } from 'lucide-react';

export interface FormulaBarProps {
  copiedNotification: string | null;
  editingCell: EditingCell | null;
  formulaInputRef: React.RefObject<HTMLInputElement | null>;
  handleSaveEdit: () => void;
  selectedCell: SelectedCell | null;
  selectedValue: any;
  setEditingCell: React.Dispatch<React.SetStateAction<EditingCell | null>>;
  setShowDescription: React.Dispatch<React.SetStateAction<boolean>>;
  showDescription: boolean;
}

/** MS Excel Style Formula Bar (Cell Address & Content Inspector) with 100% Solid Background */
export function FormulaBar({
  copiedNotification,
  editingCell,
  formulaInputRef,
  handleSaveEdit,
  selectedCell,
  selectedValue,
  setEditingCell,
  setShowDescription,
  showDescription,
}: FormulaBarProps) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 bg-grid-header border-b border-border text-xs shrink-0 z-25">
      {/* Name Box (e.g. A1, B12, or Key reference) */}
      <div className="flex items-center gap-1 px-2 py-1 bg-background border border-border rounded font-mono text-xs font-semibold text-foreground min-w-[90px] text-center shadow-2xs">
        <span>
          {selectedCell
            ? `${getColumnLetter(selectedCell.colIndex)}${selectedCell.rowIndex + 1}`
            : 'A1'}
        </span>
        <span className="text-xs font-normal text-muted-foreground ml-1">
          {selectedCell?.field ? `[${selectedCell.field}]` : ''}
        </span>
      </div>

      {/* Formula 'fx' symbol */}
      <span className="font-serif italic font-bold text-muted-foreground px-1 select-none text-sm">
        fx
      </span>

      {/* Formula Bar Input (live cell viewer & editor) */}
      <div className="flex-1 relative">
        <input
          ref={formulaInputRef}
          type="text"
          dir={selectedCell && isRtlLanguage(selectedCell.field) ? 'rtl' : 'ltr'}
          value={editingCell ? editingCell.value : selectedValue}
          onChange={e => {
            if (selectedCell) {
              if (editingCell) {
                setEditingCell({ ...editingCell, value: e.target.value });
              } else {
                setEditingCell({
                  key: selectedCell.key,
                  field: selectedCell.field,
                  value: e.target.value,
                });
              }
            }
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSaveEdit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setEditingCell(null);
            }
          }}
          placeholder={
            selectedCell
              ? `Edit [${selectedCell.field}] for key "${selectedCell.key}" (Press Enter to save)...`
              : 'Select a cell, double-click or press Enter to edit...'
          }
          className={`w-full px-2.5 py-1 bg-background border border-border rounded text-xs text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors ${selectedCell && isRtlLanguage(selectedCell.field) ? 'text-right' : 'text-left'
            }`}
        />
      </div>

      {/* Toggle Context (Description) Column */}
      <button
        type="button"
        onClick={() => setShowDescription(!showDescription)}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs border transition-colors cursor-pointer shrink-0 ${showDescription
          ? 'bg-primary/10 border-primary/30 text-primary font-medium'
          : 'bg-background border-border text-muted-foreground hover:text-foreground'
          }`}
        title="Toggle Developer Context / Description Column"
      >
        <FileText className="size-3 text-primary" />
        <span>{showDescription ? 'Context (Visible)' : 'Context'}</span>
      </button>

      {/* Copy / Paste notification pill */}
      {copiedNotification && (
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded shadow-2xs font-medium"
        >
          <Check className="size-3" />
          <span>
            {copiedNotification.startsWith('Pasted') ||
              copiedNotification.startsWith('Converted') ||
              copiedNotification.startsWith('Reverted') ||
              copiedNotification.startsWith('Reset') ||
              copiedNotification.startsWith('No ') ||
              copiedNotification.startsWith('Copied')
              ? copiedNotification
              : `Copied ${copiedNotification}`}
          </span>
        </div>
      )}
    </div>
  );
}
