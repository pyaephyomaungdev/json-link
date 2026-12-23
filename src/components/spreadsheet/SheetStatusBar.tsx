import { TranslationItem } from '@/types';
import { HorizontalScrollContainer } from '@/components/ui/horizontal-scroll-container';
import { Pin, Heart, Plus } from 'lucide-react';

export interface SheetStatusBarProps {
  catalogCount: number;
  handleResetColumnWidths: () => void;
  isFilteredSubset: boolean;
  items: TranslationItem[];
  languages: string[];
  onAddRow: () => void;
  safeFrozenCount: number;
  setFrozenCount: React.Dispatch<React.SetStateAction<number>>;
}

/** Excel Bottom Status Bar with Reset Widths option */
export function SheetStatusBar({
  catalogCount,
  handleResetColumnWidths,
  isFilteredSubset,
  items,
  languages,
  onAddRow,
  safeFrozenCount,
  setFrozenCount,
}: SheetStatusBarProps) {
  return (
    <HorizontalScrollContainer
      gradientFrom="from-grid-header"
      wrapperClassName="bg-grid-header text-[11px] sm:text-xs border-t border-border select-none shrink-0"
      className="justify-between gap-2 sm:gap-3 px-2.5 sm:px-4 py-1 sm:py-1.5 h-full min-w-full"
    >
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <span className="font-medium text-foreground whitespace-nowrap">
          {isFilteredSubset ? (
            <>
              <span className="font-bold">{catalogCount.toLocaleString()}</span> keys
              <span className="text-muted-foreground"> · </span>
              <span className="font-bold">{items.length.toLocaleString()}</span> shown
            </>
          ) : (
            <>
              <span className="font-bold">{items.length.toLocaleString()}</span> keys
            </>
          )}
        </span>
        <span className="text-muted-foreground">•</span>
        <span className="text-muted-foreground whitespace-nowrap">
          <span className="hidden sm:inline">Languages ({languages.length}): </span>
          <span className="font-semibold text-foreground">
            {languages.map(l => l.toUpperCase()).join(', ')}
          </span>
        </span>
        <span className="text-muted-foreground">•</span>
        <div className="flex items-center gap-1 text-muted-foreground whitespace-nowrap">
          <Pin className="size-3 text-primary shrink-0" />
          <span className="hidden sm:inline">Freeze:</span>
          <button
            onClick={() => setFrozenCount(safeFrozenCount > 0 ? 0 : 1)}
            className="font-medium text-foreground hover:text-primary hover:underline cursor-pointer"
            title="Click to toggle freeze panes"
          >
            {safeFrozenCount === 0
              ? 'None'
              : safeFrozenCount === 1
                ? 'Key'
                : `Key + ${languages.slice(0, safeFrozenCount - 1).map(l => l.toUpperCase()).join(', ')}`}
          </button>
          {safeFrozenCount > 0 && (
            <button
              onClick={() => setFrozenCount(0)}
              className="text-xs text-muted-foreground hover:text-destructive ml-0.5 cursor-pointer"
              title="Unfreeze all columns"
            >
              (✕)
            </button>
          )}
        </div>
        <span className="text-muted-foreground">•</span>
        <button
          onClick={handleResetColumnWidths}
          className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
          title="Reset custom column widths to defaults"
        >
          Reset Widths
        </button>
        <span className="text-muted-foreground hidden lg:inline">•</span>
        <span className="text-muted-foreground hidden lg:flex items-center gap-1.5 text-[11px]">
          Developed with <Heart className="size-3 text-rose-500 fill-rose-500 inline shrink-0" /> by{' '}
          <a href="https://pyaephyomaung.dev" target="_blank" rel="noopener noreferrer" className="font-semibold text-foreground hover:text-primary transition-colors hover:underline">Pyae Phyo Maung</a>
        </span>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0 ml-2">
        <button
          onClick={onAddRow}
          className="flex items-center gap-1 text-primary hover:underline font-semibold cursor-pointer whitespace-nowrap text-[11px] sm:text-xs"
        >
          <Plus className="size-3" />
          <span>Add Row</span>
        </button>
        <span className="text-muted-foreground hidden md:inline">•</span>
        <span className="text-[11px] text-muted-foreground hidden md:inline whitespace-nowrap">
          Arrows to navigate • Double click or Enter to edit
        </span>
      </div>
    </HorizontalScrollContainer>
  );
}
