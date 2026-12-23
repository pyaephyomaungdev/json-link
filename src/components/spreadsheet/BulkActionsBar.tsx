import { Button } from '@/components/ui/button';
import { CheckCircle2, AlertCircle, Sparkles, Trash2, X } from 'lucide-react';

export interface BulkActionsBarProps {
  handleBulkAiTranslate: () => void;
  handleBulkApprove: () => void;
  handleBulkDelete: () => void;
  handleBulkNeedsReview: () => void;
  onOpenAiTranslate: ((targetLang?: string, targetKey?: string, targetKeys?: string[]) => void) | undefined;
  selectedRowKeys: Set<string>;
  setLastSelectedRowKey: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedRowKeys: React.Dispatch<React.SetStateAction<Set<string>>>;
}

/** Floating Bulk Actions Bar when rows are selected */
export function BulkActionsBar({
  handleBulkAiTranslate,
  handleBulkApprove,
  handleBulkDelete,
  handleBulkNeedsReview,
  onOpenAiTranslate,
  selectedRowKeys,
  setLastSelectedRowKey,
  setSelectedRowKeys,
}: BulkActionsBarProps) {
  return (
    <>
      {selectedRowKeys.size > 0 && (
        <div
          data-testid="bulk-actions-bar"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-background/95 dark:bg-zinc-900/95 px-3.5 py-2 rounded-full border border-border shadow-2xl"
        >
          <div className="flex items-center gap-1.5 pr-2.5 border-r border-border text-xs font-semibold text-foreground select-none">
            <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary text-xs font-mono font-bold">
              {selectedRowKeys.size}
            </span>{' '}
            <span>{selectedRowKeys.size === 1 ? 'key selected' : 'keys selected'}</span>
          </div>

          {/* Bulk Approve */}
          <Button
            size="sm"
            onClick={handleBulkApprove}
            className="h-7 px-2.5 gap-1.5 text-xs font-semibold bg-emerald-800 hover:bg-emerald-900 text-white shadow-xs cursor-pointer"
            title="Approve all selected keys and register to Translation Memory"
          >
            <CheckCircle2 className="size-3.5" />
            <span>Approve</span>
          </Button>

          {/* Bulk Mark Needs Review */}
          <Button
            size="sm"
            variant="outline"
            onClick={handleBulkNeedsReview}
            className="h-7 px-2.5 gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/10 cursor-pointer"
            title="Mark selected keys as Needs Review"
          >
            <AlertCircle className="size-3.5" />
            <span>Needs Review</span>
          </Button>

          {/* Bulk AI Translate */}
          {onOpenAiTranslate && (
            <Button
              size="sm"
              variant="outline"
              onClick={handleBulkAiTranslate}
              className="h-7 px-2.5 gap-1.5 text-xs font-semibold text-primary border-primary/30 hover:bg-primary/10 cursor-pointer"
              title="Translate selected keys with AI"
            >
              <Sparkles className="size-3.5 text-primary" />
              <span>AI Translate</span>
            </Button>
          )}

          {/* Bulk Delete */}
          <Button
            size="sm"
            variant="ghost"
            onClick={handleBulkDelete}
            className="h-7 px-2 gap-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10 cursor-pointer"
            title="Delete selected keys"
          >
            <Trash2 className="size-3.5" />
            <span>Delete</span>
          </Button>

          {/* Deselect All */}
          <button
            onClick={() => {
              setSelectedRowKeys(new Set());
              setLastSelectedRowKey(null);
            }}
            className="p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted ml-0.5 cursor-pointer transition-colors"
            title="Deselect all rows (Esc)"
            aria-label="Deselect all rows"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
