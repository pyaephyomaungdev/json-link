import React,{ useState, useRef, useEffect, useMemo } from 'react';
import { TranslationItem, RowStatus } from '@/types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Plus,
  KeyRound,
  FileUp,
  ChevronRight,
  AlertTriangle,
  AlertCircle,
  Pencil,
  Undo2,
  CheckCircle2,
  SearchX,
  RotateCcw,
  Globe,
  Eye,
  ExternalLink,
} from 'lucide-react';
import { sanitizeContextUrl } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import { tokenizeVariables, validateVariables, isEffectivelyMissing } from '@/lib/variables';
import { detectZawgyiInItems, zawgyiToUnicode, unicodeToZawgyi, isZawgyi } from '@/lib/myanmarFont';
import { isRtlLanguage } from '@/data/languages';
import { ZawgyiConvertModal, ZawgyiCandidateRow } from './ZawgyiConvertModal';
import { IcuBuilderModal } from './IcuBuilderModal';
import { CollabPeerUser, getPeerInitials } from '@/lib/collabMeta';
import { useVirtualRows } from '@/hooks/useVirtualRows';
import { ContextMenuState, EditingCell, SelectedCell } from '@/components/spreadsheet/types';
import { FormulaBar } from '@/components/spreadsheet/FormulaBar';
import { PeerCursors } from '@/components/spreadsheet/PeerCursors';
import { CellContextMenu } from '@/components/spreadsheet/CellContextMenu';
import { SheetStatusBar } from '@/components/spreadsheet/SheetStatusBar';
import { RenameLanguageDialog } from '@/components/spreadsheet/RenameLanguageDialog';
import { BulkActionsBar } from '@/components/spreadsheet/BulkActionsBar';
import { MaxLengthDialog } from '@/components/spreadsheet/MaxLengthDialog';
import { ContextLinkDialog } from '@/components/spreadsheet/ContextLinkDialog';
import { SheetHeader } from '@/components/spreadsheet/SheetHeader';
import { RowActionsCell } from '@/components/spreadsheet/RowActionsCell';

interface SpreadsheetTableProps {
  items: TranslationItem[];
  languages: string[];
  onUpdateCell: (key: string, lang: string, value: string) => void;
  onUpdateKey: (oldKey: string, newKey: string) => void;
  onDeleteRow: (key: string) => void;
  onAddRow: () => void;
  onOpenImport: () => void;
  onDeleteLanguage?: (lang: string) => void;
  onRenameLanguage?: (oldLang: string, newLang: string) => void;
  onOpenAddLanguage?: () => void;
  onDuplicateRow?: (item: TranslationItem) => void;
  onBatchUpdate?: (updatedItems: TranslationItem[]) => void;
  /** Full catalog for column export/copy. Defaults to `items` (which may be filtered). */
  allItems?: TranslationItem[];
  onOpenAiTranslate?: (targetLang?: string, targetKey?: string, targetKeys?: string[]) => void;
  onUpdateRowStatus?: (key: string, status: RowStatus) => void;
  onUpdateMaxLength?: (key: string, maxLength?: number) => void;
  onUpdateContextUrl?: (key: string, contextUrl?: string) => void;
  onBulkUpdateStatus?: (keys: string[], status: RowStatus) => void;
  onBulkDeleteRows?: (keys: string[]) => void;
  filterMissingLang?: string | null;
  onToggleFilterMissingLang?: (lang: string) => void;
  totalItemCount?: number;
  onClearFilters?: () => void;
  activeFilter?: 'all' | 'missing';
  searchQuery?: string;
  collabPeers?: CollabPeerUser[];
  onActiveCellChange?: (key: string | null, field: string | null) => void;
  followingPeerName?: string | null;
  onStopFollowing?: () => void;
  onPointerMove?: (x: number, y: number) => void;
  onPointerLeave?: () => void;
  onScrollPositionChange?: (scrollLeft: number, scrollTop: number) => void;
  ignoreExtraVariables?: boolean;
}

const DEFAULT_COLUMN_WIDTHS: Record<string, number> = {
  key: 280,
  description: 220,
};

export const SpreadsheetTable: React.FC<SpreadsheetTableProps> = ({
  items,
  languages,
  onUpdateCell,
  onUpdateKey,
  onDeleteRow,
  onAddRow,
  onOpenImport,
  onDeleteLanguage,
  onRenameLanguage,
  onOpenAddLanguage,
  onDuplicateRow,
  onBatchUpdate,
  allItems,
  onOpenAiTranslate,
  onUpdateRowStatus,
  onUpdateMaxLength,
  onUpdateContextUrl,
  onBulkUpdateStatus,
  onBulkDeleteRows,
  ignoreExtraVariables = false,
  filterMissingLang,
  onToggleFilterMissingLang,
  totalItemCount,
  onClearFilters,
  activeFilter,
  searchQuery,
  collabPeers,
  onActiveCellChange,
  followingPeerName,
  onStopFollowing,
  onPointerMove,
  onPointerLeave,
  onScrollPositionChange,
}) => {
  const [editingCell, setEditingCell] = useState<EditingCell | null>(null);
  const [maxLengthEdit, setMaxLengthEdit] = useState<{ key: string; value: string } | null>(null);
  const [contextUrlEdit, setContextUrlEdit] = useState<{ key: string; value: string; error?: string } | null>(null);
  const [selectedCell, setSelectedCell] = useState<SelectedCell | null>(() => {
    if (items.length > 0) {
      return { key: items[0].key, field: 'key', colIndex: 0, rowIndex: 0 };
    }
    return null;
  });
  const [hasScrolledX, setHasScrolledX] = useState(false);
  const tableContainerRef = useRef<HTMLDivElement | null>(null);
  const tableWrapperRef = useRef<HTMLDivElement | null>(null);

  // Virtualization windowing for large catalogs
  const {
    startIndex: virtualStartIndex,
    endIndex: virtualEndIndex,
    topSpacerHeight,
    bottomSpacerHeight,
  } = useVirtualRows({
    containerRef: tableContainerRef,
    totalItems: items.length,
    rowHeight: 38,
    overscan: 12,
  });

  // Sync active cell to collaboration awareness
  useEffect(() => {
    if (editingCell) {
      onActiveCellChange?.(editingCell.key, editingCell.field);
    } else if (selectedCell) {
      onActiveCellChange?.(selectedCell.key, selectedCell.field);
    } else {
      onActiveCellChange?.(null, null);
    }
  }, [editingCell, selectedCell, onActiveCellChange]);


  // Keep selectedCell synchronized with visible items (handles filter, delete, reorder)
  useEffect(() => {
    setSelectedCell(prev => {
      if (!prev) return null;
      const actualRowIdx = items.findIndex(i => i.key === prev.key);
      if (actualRowIdx !== -1 && actualRowIdx !== prev.rowIndex) {
        return { ...prev, rowIndex: actualRowIdx };
      } else if (actualRowIdx === -1 && items.length > 0) {
        const clampedRow = Math.min(Math.max(0, prev.rowIndex), items.length - 1);
        return {
          ...prev,
          key: items[clampedRow].key,
          rowIndex: clampedRow,
        };
      } else if (items.length === 0) {
        return null;
      }
      return prev;
    });
  }, [items]);

  const [copiedNotification, setCopiedNotification] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [renameLangTarget, setRenameLangTarget] = useState<string | null>(null);
  const [renameLangValue, setRenameLangValue] = useState<string>('');
  const [zawgyiModalLang, setZawgyiModalLang] = useState<string | null>(null);
  const [icuBuilderTarget, setIcuBuilderTarget] = useState<{
    key: string;
    field: string;
    initialValue: string;
  } | null>(null);

  const handleStartRenameLanguage = (lang: string) => {
    setRenameLangTarget(lang);
    setRenameLangValue(lang);
  };

  const handleCellContextMenu = (
    e: React.MouseEvent,
    key: string,
    field: string,
    rowIndex: number,
    colIndex: number
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedCell({ key, field, rowIndex, colIndex });
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      key,
      field,
      rowIndex,
      colIndex,
    });
  };

  // Column widths state persisted to localStorage
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem('jsonlink_column_widths');
      if (saved) return JSON.parse(saved);
    } catch { }
    return DEFAULT_COLUMN_WIDTHS;
  });

  const getColWidth = (id: string, fallback = 280): number => {
    return columnWidths[id] ?? fallback;
  };

  const ROW_NUM_WIDTH = 70;
  const KEY_COL_WIDTH = getColWidth('key', 280);
  const DESC_COL_WIDTH = getColWidth('description', 220);
  const getLangColWidth = (lang: string) => getColWidth(lang, 280);
  const MENU_COL_WIDTH = 56;

  // Multi-select row state
  const [selectedRowKeys, setSelectedRowKeys] = useState<Set<string>>(new Set());
  const [lastSelectedRowKey, setLastSelectedRowKey] = useState<string | null>(null);

  // Sync selected keys with current items (prune removed keys)
  useEffect(() => {
    setSelectedRowKeys(prev => {
      if (prev.size === 0) return prev;
      const existingKeys = new Set(items.map(i => i.key));
      const next = new Set(Array.from(prev).filter(k => existingKeys.has(k)));
      return next.size === prev.size ? prev : next;
    });
  }, [items]);

  const handleToggleSelectAll = () => {
    if (items.length === 0) return;
    if (selectedRowKeys.size === items.length) {
      setSelectedRowKeys(new Set());
      setLastSelectedRowKey(null);
    } else {
      setSelectedRowKeys(new Set(items.map(i => i.key)));
    }
  };

  const isShiftHeldRef = useRef(false);

  const handleToggleRowSelect = (key: string, isShift?: boolean) => {
    const shift = isShift ?? isShiftHeldRef.current;
    isShiftHeldRef.current = false;
    setSelectedRowKeys(prev => {
      const next = new Set(prev);
      if (shift && lastSelectedRowKey) {
        const startIdx = items.findIndex(i => i.key === lastSelectedRowKey);
        const endIdx = items.findIndex(i => i.key === key);
        if (startIdx !== -1 && endIdx !== -1) {
          const min = Math.min(startIdx, endIdx);
          const max = Math.max(startIdx, endIdx);
          for (let i = min; i <= max; i++) {
            next.add(items[i].key);
          }
          return next;
        }
      }
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
    setLastSelectedRowKey(key);
  };

  const handleBulkApprove = () => {
    const keys = Array.from(selectedRowKeys);
    if (keys.length === 0) return;
    if (onBulkUpdateStatus) {
      onBulkUpdateStatus(keys, 'approved');
    } else if (onBatchUpdate) {
      const keySet = selectedRowKeys;
      onBatchUpdate(items.map(i => keySet.has(i.key) ? { ...i, status: 'approved' } : i));
    } else if (onUpdateRowStatus) {
      keys.forEach(k => onUpdateRowStatus(k, 'approved'));
    }
    setSelectedRowKeys(new Set());
    setLastSelectedRowKey(null);
  };

  const handleBulkNeedsReview = () => {
    const keys = Array.from(selectedRowKeys);
    if (keys.length === 0) return;
    if (onBulkUpdateStatus) {
      onBulkUpdateStatus(keys, 'needs-review');
    } else if (onBatchUpdate) {
      const keySet = selectedRowKeys;
      onBatchUpdate(items.map(i => keySet.has(i.key) ? { ...i, status: 'needs-review' } : i));
    } else if (onUpdateRowStatus) {
      keys.forEach(k => onUpdateRowStatus(k, 'needs-review'));
    }
    setSelectedRowKeys(new Set());
    setLastSelectedRowKey(null);
  };

  const handleBulkAiTranslate = () => {
    const keys = Array.from(selectedRowKeys);
    if (keys.length === 0) return;
    onOpenAiTranslate?.(undefined, undefined, keys);
  };

  const handleBulkDelete = () => {
    const keys = Array.from(selectedRowKeys);
    if (keys.length === 0) return;
    if (window.confirm(`Are you sure you want to delete ${keys.length} selected translation ${keys.length === 1 ? 'key' : 'keys'}?`)) {
      if (onBulkDeleteRows) {
        onBulkDeleteRows(keys);
      } else {
        keys.forEach(k => onDeleteRow(k));
      }
      setSelectedRowKeys(new Set());
      setLastSelectedRowKey(null);
    }
  };

  // Translation history diff/revert state: previousValues[key][lang] = oldVal
  const [previousValues, setPreviousValues] = useState<Record<string, Record<string, string>>>({});

  // Frozen columns state: 0 = unfreeze all, 1 = freeze Key (default), 2+ = freeze up to language idx + 2
  const [frozenCount, setFrozenCount] = useState<number>(1);
  const safeFrozenCount = Math.min(frozenCount, languages.length + 1);

  const isKeyFrozen = safeFrozenCount >= 1;
  const isKeyLastFrozen = safeFrozenCount === 1;

  const [showDescription, setShowDescription] = useState<boolean>(() => {
    return items.some(i => i.description && i.description.trim() !== '');
  });

  const allLangsExplicit =
    languages.length > 0 && languages.every(lang => columnWidths[lang] !== undefined);
  const totalTableWidth =
    ROW_NUM_WIDTH +
    KEY_COL_WIDTH +
    (showDescription ? DESC_COL_WIDTH : 0) +
    languages.reduce((sum, lang) => sum + getLangColWidth(lang), 0) +
    MENU_COL_WIDTH;

  // Clamp selectedCell column index when columns change (e.g. description toggled off)
  useEffect(() => {
    setSelectedCell(prev => {
      if (!prev) return null;
      const totalCols = 1 + (showDescription ? 1 : 0) + languages.length;
      if (prev.colIndex >= totalCols) {
        const newCol = Math.max(0, totalCols - 1);
        let newField = 'key';
        if (showDescription && newCol === 1) newField = 'description';
        else if (newCol > 0) {
          const langIdx = showDescription ? newCol - 2 : newCol - 1;
          newField = languages[langIdx] || 'key';
        }
        return { ...prev, colIndex: newCol, field: newField };
      }
      return prev;
    });
  }, [showDescription, languages]);

  // Follow Mode: sync selected cell to followed peer's active cell without competing scroll
  const lastFollowedCellRef = useRef<{ key: string; field: string } | null>(null);

  useEffect(() => {
    if (!followingPeerName || !collabPeers || collabPeers.length === 0) {
      lastFollowedCellRef.current = null;
      return;
    }
    const targetPeer = collabPeers.find(p => p.name === followingPeerName);
    if (!targetPeer?.activeCell?.key) return;

    const targetKey = targetPeer.activeCell.key;
    const targetField = targetPeer.activeCell.field || 'key';

    if (
      targetKey === lastFollowedCellRef.current?.key &&
      targetField === lastFollowedCellRef.current?.field
    ) {
      return;
    }

    lastFollowedCellRef.current = { key: targetKey, field: targetField };

    // Find row index
    const rowIdx = items.findIndex(i => i.key === targetKey);
    if (rowIdx !== -1) {
      const langIdx = languages.indexOf(targetField);
      const targetCol = targetField === 'key' ? 0 : (showDescription && targetField === 'description') ? 1 : (langIdx >= 0 ? langIdx + (showDescription ? 2 : 1) : 0);

      setSelectedCell(prev => {
        if (prev?.key === targetKey && prev?.field === targetField) return prev;
        return {
          key: targetKey,
          field: targetField,
          colIndex: targetCol,
          rowIndex: rowIdx,
        };
      });

      // If followed peer is on description column and it's hidden, auto-open description
      if (targetField === 'description' && !showDescription) {
        setShowDescription(true);
      }
    }
  }, [followingPeerName, collabPeers, items, languages, showDescription]);

  // Follow Mode: Silky-smooth rAF camera tracking for peer's scroll and cursor (Figma-style)
  const targetScrollPosRef = useRef<{ left: number; top: number } | null>(null);
  const scrollAnimFrameRef = useRef<number | null>(null);
  const isProgrammaticScrollRef = useRef(false);

  const followedPeer = collabPeers?.find(p => p.name === followingPeerName);
  const followedPointerX = followedPeer?.pointer?.x;
  const followedPointerY = followedPeer?.pointer?.y;
  const followedScrollLeft = followedPeer?.scroll?.left;
  const followedScrollTop = followedPeer?.scroll?.top;

  useEffect(() => {
    if (!followingPeerName) {
      if (scrollAnimFrameRef.current) {
        cancelAnimationFrame(scrollAnimFrameRef.current);
        scrollAnimFrameRef.current = null;
      }
      targetScrollPosRef.current = null;
      return;
    }

    const container = tableContainerRef.current;
    if (!container) return;

    const { clientWidth, clientHeight } = container;
    if (clientWidth <= 0 || clientHeight <= 0) return;

    let desiredLeft = container.scrollLeft;
    let desiredTop = container.scrollTop;

    const hasReportedScrollX = typeof followedScrollLeft === 'number' && !isNaN(followedScrollLeft);
    const hasReportedScrollY = typeof followedScrollTop === 'number' && !isNaN(followedScrollTop);

    // 1. Align to followedScrollLeft and followedScrollTop as primary baseline targets
    if (hasReportedScrollX) {
      desiredLeft = followedScrollLeft;
    }
    if (hasReportedScrollY) {
      desiredTop = followedScrollTop;
    }

    // 2. Clamping and safe margin logic
    if (
      typeof followedPointerX === 'number' &&
      typeof followedPointerY === 'number' &&
      !isNaN(followedPointerX) &&
      !isNaN(followedPointerY)
    ) {
      const SAFE_LEFT = isKeyFrozen ? 280 : 70;
      const SAFE_RIGHT = 80;
      const SAFE_TOP = 95; // table header (~40px) + follow banner (~44px) + margin
      const SAFE_BOTTOM = 80;

      if (hasReportedScrollX) {
        // Only nudge desiredLeft when cursor is going off-screen to the right (follower has narrower screen)
        // Do NOT pull desiredLeft backwards when followedPointerX < desiredLeft + SAFE_LEFT if leader set followedScrollLeft!
        if (followedPointerX > desiredLeft + clientWidth - SAFE_RIGHT) {
          desiredLeft = Math.max(0, followedPointerX - (clientWidth - SAFE_RIGHT));
        }
      } else {
        // Fallback mode when followedScrollLeft is not reported: ensure cursor is comfortably visible
        if (followedPointerX < desiredLeft + SAFE_LEFT) {
          desiredLeft = Math.max(0, followedPointerX - SAFE_LEFT);
        } else if (followedPointerX > desiredLeft + clientWidth - SAFE_RIGHT) {
          desiredLeft = Math.max(0, followedPointerX - (clientWidth - SAFE_RIGHT));
        }
      }

      if (hasReportedScrollY) {
        if (followedPointerY > desiredTop + clientHeight - SAFE_BOTTOM) {
          desiredTop = Math.max(0, followedPointerY - (clientHeight - SAFE_BOTTOM));
        }
      } else {
        if (followedPointerY < desiredTop + SAFE_TOP) {
          desiredTop = Math.max(0, followedPointerY - SAFE_TOP);
        } else if (followedPointerY > desiredTop + clientHeight - SAFE_BOTTOM) {
          desiredTop = Math.max(0, followedPointerY - (clientHeight - SAFE_BOTTOM));
        }
      }
    }

    targetScrollPosRef.current = {
      left: Math.round(desiredLeft),
      top: Math.round(desiredTop),
    };

    const runScrollLoop = () => {
      const c = tableContainerRef.current;
      const target = targetScrollPosRef.current;
      if (!c || !target) {
        scrollAnimFrameRef.current = null;
        return;
      }

      const diffX = target.left - c.scrollLeft;
      const diffY = target.top - c.scrollTop;

      // If already within sub-pixel threshold, snap to target and finish (1.5px deadzone)
      if (Math.abs(diffX) < 1.5 && Math.abs(diffY) < 1.5) {
        isProgrammaticScrollRef.current = true;
        c.scrollLeft = target.left;
        c.scrollTop = target.top;
        scrollAnimFrameRef.current = null;
        return;
      }

      // Smooth lerping with factor 0.18
      isProgrammaticScrollRef.current = true;
      c.scrollLeft += Math.round(diffX * 0.18) || (diffX > 0 ? 1 : -1);
      c.scrollTop += Math.round(diffY * 0.18) || (diffY > 0 ? 1 : -1);

      scrollAnimFrameRef.current = requestAnimationFrame(runScrollLoop);
    };

    if (scrollAnimFrameRef.current === null) {
      if (typeof requestAnimationFrame === 'function') {
        scrollAnimFrameRef.current = requestAnimationFrame(runScrollLoop);
      } else {
        isProgrammaticScrollRef.current = true;
        container.scrollLeft = targetScrollPosRef.current.left;
        container.scrollTop = targetScrollPosRef.current.top;
      }
    }
  }, [
    followingPeerName,
    followedPointerX,
    followedPointerY,
    followedScrollLeft,
    followedScrollTop,
    isKeyFrozen,
  ]);

  // Clean up animation frame on unmount
  useEffect(() => {
    return () => {
      if (scrollAnimFrameRef.current) {
        cancelAnimationFrame(scrollAnimFrameRef.current);
        scrollAnimFrameRef.current = null;
      }
    };
  }, []);

  // Follow Mode: Press Escape key anywhere in window to exit follow mode
  useEffect(() => {
    if (!followingPeerName) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onStopFollowing?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [followingPeerName, onStopFollowing]);

  // Follow Mode: Gracefully auto-exit if followed peer disconnects or leaves the room
  useEffect(() => {
    if (!followingPeerName || !collabPeers || collabPeers.length === 0) return;
    const isPeerStillPresent = collabPeers.some(p => p.name === followingPeerName);
    if (!isPeerStillPresent) {
      onStopFollowing?.();
    }
  }, [followingPeerName, collabPeers, onStopFollowing]);

  // Track resizing divider drag
  const resizingColRef = useRef<{ colId: string; startX: number; startWidth: number } | null>(null);

  const handleStartResize = (colId: string, currentWidth: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    resizingColRef.current = {
      colId,
      startX: e.clientX,
      startWidth: currentWidth,
    };

    const handleMouseMove = (ev: MouseEvent) => {
      const resize = resizingColRef.current;
      if (!resize) return;
      const delta = ev.clientX - resize.startX;
      const newW = Math.max(120, Math.min(900, resize.startWidth + delta));
      const targetColId = resize.colId;
      setColumnWidths(prev => ({
        ...prev,
        [targetColId]: newW,
      }));
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      if (resizingColRef.current) {
        setColumnWidths(latest => {
          try {
            localStorage.setItem('jsonlink_column_widths', JSON.stringify(latest));
          } catch { }
          return latest;
        });
        resizingColRef.current = null;
      }
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleResetColumnWidths = () => {
    setColumnWidths(DEFAULT_COLUMN_WIDTHS);
    try {
      localStorage.removeItem('jsonlink_column_widths');
    } catch { }
    setCopiedNotification('Reset column widths to default');
    setTimeout(() => setCopiedNotification(null), 1500);
  };

  const zawgyiStats = useMemo(() => {
    const stats: Record<string, ReturnType<typeof detectZawgyiInItems>> = {};
    for (const lang of languages) {
      // Pre-check: skip the heavier ZG scan for languages with no Myanmar characters at all.
      // Must scan ALL items — sampling a subset would miss Zawgyi rows deeper in the data.
      if (lang === 'my') {
        stats[lang] = detectZawgyiInItems(items, lang);
      } else {
        const mightHaveBurmese = items.some(
          i => typeof i[lang] === 'string' && /[\u1000-\u109f]/.test(i[lang])
        );
        stats[lang] = mightHaveBurmese
          ? detectZawgyiInItems(items, lang)
          : { hasZawgyi: false, count: 0 };
      }
    }
    return stats;
  }, [items, languages]);

  // Wrapped update cell that preserves diff for 1-click Revert
  const handleInternalUpdateCell = (key: string, lang: string, value: string) => {
    const currentItem = items.find(i => i.key === key);
    const oldVal = currentItem ? currentItem[lang] || '' : '';
    if (oldVal !== value) {
      setPreviousValues(prev => ({
        ...prev,
        [key]: {
          ...prev[key],
          [lang]: oldVal,
        },
      }));
    }
    onUpdateCell(key, lang, value);
  };

  const handleRevertCell = (key: string, lang: string) => {
    const prevVal = previousValues[key]?.[lang];
    if (prevVal !== undefined) {
      onUpdateCell(key, lang, prevVal);
      setPreviousValues(prev => {
        const updated = { ...prev };
        if (updated[key]) {
          delete updated[key][lang];
          if (Object.keys(updated[key]).length === 0) {
            delete updated[key];
          }
        }
        return updated;
      });
      setCopiedNotification(`Reverted to previous translation`);
      setTimeout(() => setCopiedNotification(null), 1500);
    }
  };

  const handleConvertZawgyiToUnicode = (lang: string) => {
    setZawgyiModalLang(lang);
  };

  const handleConfirmZawgyiConversion = (conversions: ZawgyiCandidateRow[]) => {
    if (!onBatchUpdate || !zawgyiModalLang) return;
    const lang = zawgyiModalLang;
    const convMap = new Map(conversions.map(c => [c.key, c.after]));
    const prevMap: Record<string, string> = {};
    let count = 0;

    const updated = items.map(item => {
      const convertedVal = convMap.get(item.key);
      if (convertedVal !== undefined) {
        count++;
        prevMap[item.key] = item[lang] as string;
        return { ...item, [lang]: convertedVal };
      }
      return item;
    });

    if (count > 0) {
      setPreviousValues(prev => {
        const next = { ...prev };
        for (const [k, oldText] of Object.entries(prevMap)) {
          next[k] = { ...next[k], [lang]: oldText };
        }
        return next;
      });
      onBatchUpdate(updated);
      setCopiedNotification(`Converted ${count} Zawgyi cell${count > 1 ? 's' : ''} to Unicode in ${lang.toUpperCase()}`);
    }
    setTimeout(() => setCopiedNotification(null), 2500);
  };

  const handleConvertCellZawgyiToUnicode = (key: string, lang: string) => {
    const item = items.find(i => i.key === key);
    if (!item) return;
    const val = item[lang];
    if (typeof val === 'string' && val) {
      const converted = zawgyiToUnicode(val);
      handleInternalUpdateCell(key, lang, converted);
      setCopiedNotification(`Converted cell to Unicode`);
      setTimeout(() => setCopiedNotification(null), 1500);
    }
  };

  const handleConvertUnicodeToZawgyi = (lang: string) => {
    if (!onBatchUpdate) return;
    const prevMap: Record<string, string> = {};
    const updated = items.map(item => {
      const val = item[lang];
      if (typeof val === 'string' && val) {
        prevMap[item.key] = val;
        return { ...item, [lang]: unicodeToZawgyi(val) };
      }
      return item;
    });
    setPreviousValues(prev => {
      const next = { ...prev };
      for (const [k, oldText] of Object.entries(prevMap)) {
        next[k] = { ...next[k], [lang]: oldText };
      }
      return next;
    });
    onBatchUpdate(updated);
    setCopiedNotification(`Converted ${lang.toUpperCase()} to Zawgyi`);
    setTimeout(() => setCopiedNotification(null), 1500);
  };

  const getFreezeLineClass = (isLast: boolean) =>
    isLast
      ? 'border-r border-border shadow-[2px_0_4px_-1px_rgba(0,0,0,0.06)] dark:shadow-[2px_0_4px_-1px_rgba(0,0,0,0.3)]'
      : 'border-r border-border';

  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const formulaInputRef = useRef<HTMLInputElement>(null);

  // Auto-focus and select input ONLY once when entering edit mode for a cell,
  // preventing re-selection on every keystroke/character delete
  const activeEditId = editingCell ? `${editingCell.key}:${editingCell.field}` : null;
  const prevActiveEditIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (activeEditId && activeEditId !== prevActiveEditIdRef.current) {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      }
    }
    prevActiveEditIdRef.current = activeEditId;
  }, [activeEditId]);

  const handleStartEdit = (key: string, field: string, currentValue: string) => {
    setEditingCell({ key, field, value: currentValue });
  };

  const handleSaveEdit = () => {
    if (!editingCell) return;

    if (editingCell.field === 'key') {
      const trimmed = editingCell.value.trim();
      if (trimmed && trimmed !== editingCell.key) {
        onUpdateKey(editingCell.key, trimmed);
      }
    } else {
      handleInternalUpdateCell(editingCell.key, editingCell.field, editingCell.value);
    }

    setEditingCell(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (!e.shiftKey || e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSaveEdit();
      // Excel-like: move down to next row on Enter
      if (selectedCell && selectedCell.rowIndex < items.length - 1) {
        const nextRow = selectedCell.rowIndex + 1;
        setSelectedCell({
          key: items[nextRow].key,
          field: selectedCell.field,
          colIndex: selectedCell.colIndex,
          rowIndex: nextRow,
        });
      }
    } else if (e.key === 'Escape') {
      setEditingCell(null);
    }
  };

  // Keyboard navigation across cells when NOT editing
  const handleTableKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && selectedRowKeys.size > 0) {
      e.preventDefault();
      setSelectedRowKeys(new Set());
      setLastSelectedRowKey(null);
      return;
    }

    if (editingCell || !selectedCell || items.length === 0) return;

    const totalCols = 1 + (showDescription ? 1 : 0) + languages.length;
    const totalRows = items.length;

    const getColInfoFromIndex = (colIdx: number) => {
      if (colIdx === 0) return 'key';
      if (showDescription && colIdx === 1) return 'description';
      const langIdx = showDescription ? colIdx - 2 : colIdx - 1;
      return languages[langIdx] || 'key';
    };

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.key)) {
      if (followingPeerName) {
        onStopFollowing?.();
      }
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const newRow = Math.max(0, selectedCell.rowIndex - 1);
      setSelectedCell({
        key: items[newRow].key,
        field: selectedCell.field,
        colIndex: selectedCell.colIndex,
        rowIndex: newRow,
      });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const newRow = Math.min(totalRows - 1, selectedCell.rowIndex + 1);
      setSelectedCell({
        key: items[newRow].key,
        field: selectedCell.field,
        colIndex: selectedCell.colIndex,
        rowIndex: newRow,
      });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const newCol = Math.max(0, selectedCell.colIndex - 1);
      const field = getColInfoFromIndex(newCol);
      setSelectedCell({
        key: selectedCell.key,
        field,
        colIndex: newCol,
        rowIndex: selectedCell.rowIndex,
      });
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const newCol = Math.min(totalCols - 1, selectedCell.colIndex + 1);
      const field = getColInfoFromIndex(newCol);
      setSelectedCell({
        key: selectedCell.key,
        field,
        colIndex: newCol,
        rowIndex: selectedCell.rowIndex,
      });
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        let newCol = selectedCell.colIndex - 1;
        let newRow = selectedCell.rowIndex;
        if (newCol < 0) {
          newCol = totalCols - 1;
          newRow = Math.max(0, newRow - 1);
        }
        const field = getColInfoFromIndex(newCol);
        setSelectedCell({
          key: items[newRow].key,
          field,
          colIndex: newCol,
          rowIndex: newRow,
        });
      } else {
        let newCol = selectedCell.colIndex + 1;
        let newRow = selectedCell.rowIndex;
        if (newCol >= totalCols) {
          newCol = 0;
          newRow = Math.min(totalRows - 1, newRow + 1);
        }
        const field = getColInfoFromIndex(newCol);
        setSelectedCell({
          key: items[newRow].key,
          field,
          colIndex: newCol,
          rowIndex: newRow,
        });
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const currItem = items.find(i => i.key === selectedCell.key) || items[selectedCell.rowIndex];
      if (currItem) {
        const val = selectedCell.field === 'key' ? currItem.key : currItem[selectedCell.field] || '';
        handleStartEdit(currItem.key, selectedCell.field, val);
      }
    }
  };

  const handleCopyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedNotification(label);
    setTimeout(() => setCopiedNotification(null), 1500);
  };

  const handlePasteFromClipboard = async (targetKey: string, targetField: string) => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return;
      if (targetField === 'key') {
        const trimmed = text.trim();
        if (trimmed && trimmed !== targetKey) {
          onUpdateKey(targetKey, trimmed);
          if (selectedCell?.key === targetKey) {
            setSelectedCell(prev => prev ? { ...prev, key: trimmed } : null);
          }
        }
      } else {
        handleInternalUpdateCell(targetKey, targetField, text);
      }
      setCopiedNotification('Pasted from clipboard');
      setTimeout(() => setCopiedNotification(null), 1200);
    } catch {
      setCopiedNotification('Clipboard access denied');
      setTimeout(() => setCopiedNotification(null), 1500);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (editingCell || !selectedCell || items.length === 0) return;

    const clipText = e.clipboardData.getData('text/plain');
    if (!clipText) return;

    const rawRows = clipText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    if (rawRows.length > 1 && rawRows[rawRows.length - 1] === '') {
      rawRows.pop();
    }

    const grid = rawRows.map(r => r.split('\t'));
    const isMultiCell = grid.length > 1 || (grid[0] && grid[0].length > 1);

    if (!isMultiCell) {
      const val = grid[0][0];
      if (selectedCell.field === 'key') {
        const trimmed = val.trim();
        if (trimmed && trimmed !== selectedCell.key) {
          onUpdateKey(selectedCell.key, trimmed);
          setSelectedCell({ ...selectedCell, key: trimmed });
        }
      } else {
        handleInternalUpdateCell(selectedCell.key, selectedCell.field, val);
      }
      setCopiedNotification('Pasted into cell');
      setTimeout(() => setCopiedNotification(null), 1200);
      return;
    }

    // Multi-cell block paste
    e.preventDefault();
    const updatedItems: Array<TranslationItem & { __sourceKey: string }> = items.map(item => ({
      ...item,
      __sourceKey: item.key,
    }));
    const startRow = selectedCell.rowIndex;
    const startCol = selectedCell.colIndex;
    let updatedCount = 0;

    grid.forEach((rowCells, rOffset) => {
      const targetRowIdx = startRow + rOffset;
      if (targetRowIdx < updatedItems.length) {
        rowCells.forEach((cellVal, cOffset) => {
          const targetColIdx = startCol + cOffset;
          // Determine the target field accounting for showDescription
          let targetField: string | null = null;
          if (targetColIdx === 0) {
            targetField = 'key';
          } else if (showDescription && targetColIdx === 1) {
            targetField = 'description';
          } else {
            const langIdx = targetColIdx - (showDescription ? 2 : 1);
            if (langIdx >= 0 && langIdx < languages.length) {
              targetField = languages[langIdx];
            }
          }

          if (targetField === 'key') {
            const cleanKey = cellVal.trim();
            if (cleanKey) {
              updatedItems[targetRowIdx].key = cleanKey;
              updatedCount++;
            }
          } else if (targetField === 'description') {
            updatedItems[targetRowIdx].description = cellVal;
            updatedCount++;
          } else if (targetField) {
            updatedItems[targetRowIdx][targetField] = cellVal;
            updatedCount++;
          }
        });
      }
    });

    if (onBatchUpdate) {
      onBatchUpdate(updatedItems);
    }
    setCopiedNotification(`Pasted ${grid.length}×${grid[0].length} cells (${updatedCount} values)`);
    setTimeout(() => setCopiedNotification(null), 2000);
  };

  useEffect(() => {
    const handleGlobalCopy = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'c' && !editingCell && selectedCell) {
        const item = items.find(i => i.key === selectedCell.key);
        if (item) {
          const text = selectedCell.field === 'key' ? item.key : item[selectedCell.field] || '';
          navigator.clipboard.writeText(text);
          setCopiedNotification(`Copied`);
          setTimeout(() => setCopiedNotification(null), 1200);
        }
      }
    };

    window.addEventListener('keydown', handleGlobalCopy);
    return () => window.removeEventListener('keydown', handleGlobalCopy);
  }, [selectedCell, editingCell, items]);

  const itemByKey = React.useMemo(() => {
    const map = new Map<string, TranslationItem>();
    for (const item of items) {
      map.set(item.key, item);
    }
    return map;
  }, [items]);

  const missingCountByLang = React.useMemo(() => {
    const sourceLang = languages.includes('en') ? 'en' : languages[0];
    const counts: Record<string, number> = {};
    for (const lang of languages) {
      counts[lang] = 0;
    }
    for (const item of items) {
      const srcVal = item[sourceLang];
      for (const lang of languages) {
        if (isEffectivelyMissing(item[lang], srcVal)) {
          counts[lang]++;
        }
      }
    }
    return counts;
  }, [items, languages]);

  // Find currently selected cell's value for the MS Excel Formula bar
  const selectedValue = selectedCell
    ? selectedCell.field === 'key'
      ? selectedCell.key
      : (items[selectedCell.rowIndex]?.key === selectedCell.key
          ? items[selectedCell.rowIndex]
          : itemByKey.get(selectedCell.key))?.[selectedCell.field] || ''
    : '';

  const exportItems = allItems ?? items;
  const isFilterEmpty = items.length === 0 && (totalItemCount ?? 0) > 0;
  const isMissingOnlyFilter =
    isFilterEmpty && (activeFilter === 'missing' || Boolean(filterMissingLang)) && !searchQuery;
  const catalogCount = totalItemCount ?? items.length;
  const isFilteredSubset = catalogCount !== items.length;

  return (
    <div
      role="grid"
      aria-label="Localization spreadsheet"
      className="flex-1 flex flex-col w-full h-full min-h-0 select-none bg-background outline-none"
      onPaste={handlePaste}
      onKeyDown={handleTableKeyDown}
      tabIndex={0}
    >
      {/* MS Excel Style Formula Bar (Cell Address & Content Inspector) with 100% Solid Background */}
      <FormulaBar
        copiedNotification={copiedNotification}
        editingCell={editingCell}
        formulaInputRef={formulaInputRef}
        handleSaveEdit={handleSaveEdit}
        selectedCell={selectedCell}
        selectedValue={selectedValue}
        setEditingCell={setEditingCell}
        setShowDescription={setShowDescription}
        showDescription={showDescription}
      />

      {/* Active Column-specific Missing Filter Alert Banner */}
      {filterMissingLang && (
        <div className="flex items-center justify-between px-3 py-1.5 bg-amber-500/10 dark:bg-amber-950/30 border-b border-amber-500/20 text-xs text-amber-900 dark:text-amber-200 shrink-0 z-20">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="truncate">
              Filtering missing keys in <strong>{filterMissingLang.toUpperCase()}</strong> ({items.length} of {totalItemCount ?? items.length} keys shown)
            </span>
          </div>
          {onToggleFilterMissingLang && (
            <button
              type="button"
              onClick={() => onToggleFilterMissingLang(filterMissingLang)}
              className="px-2.5 py-0.5 text-xs font-semibold rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 dark:text-amber-100 transition-colors cursor-pointer shrink-0 ml-2"
            >
              Show All Keys
            </button>
          )}
        </div>
      )}

      {/* True Excel Spreadsheet Table: Edge-to-edge, Horizontal Scroll on Overflow, Dynamic Freeze Panes */}
      <div
        ref={tableContainerRef}
        className="flex-1 overflow-auto relative w-full h-full bg-background"
        onScroll={(e) => {
          if (isProgrammaticScrollRef.current) {
            isProgrammaticScrollRef.current = false;
            return;
          }
          // If user manually scrolls with mouse wheel/trackpad/touch while following, effortlessly exit follow mode
          if (followingPeerName) {
            onStopFollowing?.();
          }
          if (e.currentTarget.scrollLeft > 20 && !hasScrolledX) {
            setHasScrolledX(true);
          }
          onScrollPositionChange?.(e.currentTarget.scrollLeft, e.currentTarget.scrollTop);
        }}
      >
        {/* Floating Follow Mode Indicator Banner */}
        {followingPeerName && (
          <div className="sticky top-11 z-55 flex justify-center pointer-events-none pb-2">
            <div
              className="pointer-events-auto flex items-center gap-2 px-3 py-1 rounded-full text-white shadow-lg text-xs font-medium border border-white/20 bg-amber-600/95 dark:bg-amber-700/95 bg-[var(--peer-color)]"
              style={
                followedPeer?.color
                  ? ({ '--peer-color': followedPeer.color } as React.CSSProperties)
                  : undefined
              }
            >
              <span className="size-2 rounded-full bg-white animate-ping" />
              {followedPeer && (
                <span className="size-4 rounded-full bg-white/25 flex items-center justify-center text-[9px] font-bold">
                  {getPeerInitials(followedPeer.name)}
                </span>
              )}
              <Eye className="size-3.5 stroke-[2.5]" />
              <span>
                Following <strong>{followingPeerName}</strong>'s screen
              </span>
              {onStopFollowing && (
                <button
                  type="button"
                  onClick={onStopFollowing}
                  className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/20 hover:bg-black/35 text-[11px] font-semibold transition-colors cursor-pointer"
                  title="Stop Following (Esc)"
                >
                  <span>Stop</span>
                  <kbd className="hidden sm:inline-block px-1 py-0.2 rounded bg-black/25 text-[9px] font-mono leading-tight">Esc</kbd>
                </button>
              )}
            </div>
          </div>
        )}

        {!hasScrolledX && languages.length > 1 && (
          <div className="sm:hidden pointer-events-none sticky bottom-3 float-right mr-3 z-30 flex items-center gap-1 px-2.5 py-1 rounded-full bg-card/95 text-muted-foreground border border-border shadow-md text-xs font-medium transition-opacity animate-pulse">
            <span>Swipe columns</span>
            <ChevronRight className="size-3 text-primary" />
          </div>
        )}
        <div
          ref={tableWrapperRef}
          className="relative"
          style={allLangsExplicit ? { width: totalTableWidth } : { width: '100%', minWidth: totalTableWidth }}
          onPointerMove={(e) => {
            if (!onPointerMove) return;
            const wrapper = tableWrapperRef.current;
            if (!wrapper) return;
            const rect = wrapper.getBoundingClientRect();
            onPointerMove(e.clientX - rect.left, e.clientY - rect.top);
          }}
          onPointerLeave={() => {
            onPointerLeave?.();
          }}
        >
          <table className="w-full table-fixed border-separate border-spacing-0 text-left">
          {/* Column widths group to ensure columns never squish or jump on scroll */}
          <colgroup>
            <col style={{ width: ROW_NUM_WIDTH, minWidth: ROW_NUM_WIDTH }} />
            <col style={{ width: KEY_COL_WIDTH, minWidth: KEY_COL_WIDTH }} />
            {showDescription && (
              <col style={{ width: DESC_COL_WIDTH, minWidth: DESC_COL_WIDTH }} />
            )}
            {languages.map(lang => (
              <col
                key={lang}
                style={columnWidths[lang] !== undefined ? { width: columnWidths[lang] } : undefined}
              />
            ))}
            <col style={{ width: MENU_COL_WIDTH, minWidth: MENU_COL_WIDTH }} />
          </colgroup>

          {/* Top Column Headers */}
          <SheetHeader
            DESC_COL_WIDTH={DESC_COL_WIDTH}
            KEY_COL_WIDTH={KEY_COL_WIDTH}
            MENU_COL_WIDTH={MENU_COL_WIDTH}
            ROW_NUM_WIDTH={ROW_NUM_WIDTH}
            columnWidths={columnWidths}
            exportItems={exportItems}
            filterMissingLang={filterMissingLang}
            getFreezeLineClass={getFreezeLineClass}
            getLangColWidth={getLangColWidth}
            handleConvertUnicodeToZawgyi={handleConvertUnicodeToZawgyi}
            handleConvertZawgyiToUnicode={handleConvertZawgyiToUnicode}
            handleCopyText={handleCopyText}
            handleStartRenameLanguage={handleStartRenameLanguage}
            handleStartResize={handleStartResize}
            handleToggleSelectAll={handleToggleSelectAll}
            isKeyFrozen={isKeyFrozen}
            isKeyLastFrozen={isKeyLastFrozen}
            items={items}
            languages={languages}
            missingCountByLang={missingCountByLang}
            onDeleteLanguage={onDeleteLanguage}
            onOpenAiTranslate={onOpenAiTranslate}
            onRenameLanguage={onRenameLanguage}
            onToggleFilterMissingLang={onToggleFilterMissingLang}
            safeFrozenCount={safeFrozenCount}
            selectedRowKeys={selectedRowKeys}
            setFrozenCount={setFrozenCount}
            setLastSelectedRowKey={setLastSelectedRowKey}
            setSelectedRowKeys={setSelectedRowKeys}
            setShowDescription={setShowDescription}
            showDescription={showDescription}
            zawgyiStats={zawgyiStats}
          />

          {/* Full Spreadsheet Body */}
          <tbody className="text-sm font-sans">
            {items.length === 0 ? (
              <tr aria-hidden="true">
                <td
                  colSpan={3 + (showDescription ? 1 : 0) + languages.length}
                  className="p-0 border-0 h-96"
                />
              </tr>
            ) : (
              <>
                {topSpacerHeight > 0 && (
                  <tr style={{ height: topSpacerHeight }} aria-hidden="true">
                    <td
                      colSpan={3 + (showDescription ? 1 : 0) + languages.length}
                      className="p-0 border-0 pointer-events-none"
                      aria-label="Spacer row"
                    />
                  </tr>
                )}
                {items.slice(virtualStartIndex, virtualEndIndex).map((item, sliceIdx) => {
                  const rowIdx = virtualStartIndex + sliceIdx;
                  const rowNumber = rowIdx + 1;
                  const isKeySelected =
                    selectedCell?.key === item.key && selectedCell.field === 'key';
                  const rowStatus: RowStatus = item.status || 'draft';
                  const isRowSelected = selectedRowKeys.has(item.key);

                  return (
                    <tr
                      key={item.key}
                      className="group transition-colors"
                    >
                      {/* Row Number, Selection Checkbox & Review Status Indicator */}
                      <td
                        style={{ width: ROW_NUM_WIDTH, minWidth: ROW_NUM_WIDTH, left: 0 }}
                        onClick={() =>
                          setSelectedCell({
                            key: item.key,
                            field: 'key',
                            colIndex: 0,
                            rowIndex: rowIdx,
                          })
                        }
                        onContextMenu={(e) => handleCellContextMenu(e, item.key, 'key', rowIdx, 0)}
                        className={`py-1 px-1.5 text-center text-xs font-mono text-muted-foreground ${isRowSelected
                          ? 'bg-primary/15 dark:bg-primary/25 text-foreground font-medium'
                          : 'bg-grid-header group-hover:bg-muted group-hover:text-foreground'
                          } sticky left-0 z-20 select-none cursor-pointer transition-colors border-b border-border ${getFreezeLineClass(safeFrozenCount === 0)}`}
                      >
                        <div className="flex items-center justify-between px-0.5">
                          <div
                            role="presentation"
                            className="p-1 -m-1 flex items-center justify-center"
                          >
                            <Checkbox
                              checked={isRowSelected}
                              onCheckedChange={() => handleToggleRowSelect(item.key)}
                              className={`size-4 rounded-[3px] border-2 shrink-0 transition-opacity cursor-pointer ${isRowSelected
                                  ? 'opacity-100 border-primary'
                                  : 'opacity-35 group-hover:opacity-100 hover:opacity-100 border-muted-foreground/50'
                                }`}
                              aria-label={isRowSelected ? `Deselect row ${rowNumber}` : `Select row ${rowNumber}`}
                              title={isRowSelected ? `Deselect row ${rowNumber}` : `Select row ${rowNumber}`}
                            />
                          </div>
                          <span className="text-[11px] font-mono select-none">{rowNumber}</span>

                          {/* Row Review Status Dropdown Indicator */}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                onClick={(e) => e.stopPropagation()}
                                className="p-0.5 rounded hover:bg-muted/80 cursor-pointer transition-colors inline-flex items-center justify-center shrink-0"
                                title={`Review Status: ${rowStatus}. Click to change.`}
                              >
                                {rowStatus === 'approved' ? (
                                  <span className="size-2 rounded-full bg-emerald-500 inline-block shadow-2xs" />
                                ) : rowStatus === 'needs-review' ? (
                                  <span className="size-2 rounded-full bg-amber-500 inline-block shadow-2xs" />
                                ) : (
                                  <span className="size-1.5 rounded-full bg-border group-hover:bg-muted-foreground/50 inline-block transition-colors" />
                                )}
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-36">
                              <DropdownMenuLabel className="text-xs">Row Review Status</DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => onUpdateRowStatus?.(item.key, 'draft')}
                                className="text-xs cursor-pointer gap-1.5"
                              >
                                <span className="size-2 rounded-full bg-slate-400" />
                                <span>Draft</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => onUpdateRowStatus?.(item.key, 'needs-review')}
                                className="text-xs cursor-pointer gap-1.5 text-amber-600 dark:text-amber-400"
                              >
                                <span className="size-2 rounded-full bg-amber-500" />
                                <span>Needs Review</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => onUpdateRowStatus?.(item.key, 'approved')}
                                className="text-xs cursor-pointer gap-1.5 text-emerald-600 dark:text-emerald-400"
                              >
                                <span className="size-2 rounded-full bg-emerald-500" />
                                <span>Approved</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </td>

                      {/* Translation Key Column */}
                      {(() => {
                        const contextUrl = sanitizeContextUrl(item.contextUrl);
                        const keyPeer = collabPeers?.find(p => p.activeCell?.key === item.key && p.activeCell?.field === 'key');

                        return (
                          <td
                            key="key"
                            data-cell-key={item.key}
                            data-cell-field="key"
                            style={{
                              width: KEY_COL_WIDTH,
                              minWidth: KEY_COL_WIDTH,
                              left: isKeyFrozen ? ROW_NUM_WIDTH : undefined,
                            }}
                            onClick={() => {
                              if (followingPeerName) onStopFollowing?.();
                              setSelectedCell({
                                key: item.key,
                                field: 'key',
                                colIndex: 0,
                                rowIndex: rowIdx,
                              });
                            }}
                            onContextMenu={(e) => handleCellContextMenu(e, item.key, 'key', rowIdx, 0)}
                            className={`py-1.5 px-3 font-mono text-xs overflow-hidden ${isRowSelected
                                ? 'bg-primary/10 dark:bg-primary/20 group-hover:bg-primary/15 dark:group-hover:bg-primary/25'
                                : 'bg-card group-hover:bg-muted hover:!bg-muted'
                              } ${isKeyFrozen ? 'sticky z-15' : 'relative z-0'} border-b border-border transition-colors cursor-pointer ${getFreezeLineClass(isKeyLastFrozen)} ${isKeySelected
                                ? `outline outline-2 outline-primary outline-offset-[-2px] ${isKeyFrozen ? 'z-18' : 'z-10'}`
                                : ''
                              }`}
                          >
                            {keyPeer && (
                              <div
                                className="absolute inset-0 pointer-events-none z-20 border-2 border-[var(--peer-color)]"
                                style={{ '--peer-color': keyPeer.color } as React.CSSProperties}
                              >
                                <span className="absolute top-0 right-0 z-30 px-1.5 py-0.5 text-[9px] leading-none font-medium text-white rounded-bl shadow-xs tracking-tight font-sans whitespace-nowrap bg-[var(--peer-color)]">
                                  {keyPeer.name}
                                </span>
                              </div>
                            )}
                            {editingCell?.key === item.key && editingCell.field === 'key' ? (
                              <input
                                ref={inputRef as React.RefObject<HTMLInputElement>}
                                type="text"
                                value={editingCell.value}
                                onChange={e =>
                                  setEditingCell({ ...editingCell, value: e.target.value })
                                }
                                onBlur={handleSaveEdit}
                                onKeyDown={handleKeyDown}
                                className="w-full px-2 py-0.5 bg-background border border-primary rounded text-xs font-mono outline-none shadow-2xs"
                              />
                            ) : (
                              <div
                                className="group/keycell flex items-center justify-between gap-1.5 min-w-0 cursor-pointer"
                                onDoubleClick={() => handleStartEdit(item.key, 'key', item.key)}
                                title="Double-click to edit key name"
                              >
                                <span className="font-semibold truncate text-foreground">
                                  {item.key}
                                </span>
                                <span className="inline-flex items-center gap-1 shrink-0">
                                  {contextUrl && (
                                    <button
                                      type="button"
                                      onClick={event => {
                                        event.stopPropagation();
                                        const destination = new URL(contextUrl);
                                        if (window.confirm(`Open external site ${destination.origin}?\n\n${destination.href}`)) {
                                          window.open(destination.href, '_blank', 'noopener,noreferrer');
                                        }
                                      }}
                                      className="p-0.5 rounded text-primary hover:bg-primary/10 transition-colors"
                                      title={`Open context link: ${contextUrl}`}
                                      aria-label={`Open context link for ${item.key}`}
                                    >
                                      <ExternalLink className="size-3" />
                                    </button>
                                  )}
                                  <Pencil className="size-3 text-muted-foreground/40 opacity-0 group-hover/keycell:opacity-100 transition-opacity shrink-0" />
                                </span>
                              </div>
                            )}
                          </td>
                        );
                      })()}

                      {/* Context / Description Cell */}
                      {showDescription && (() => {
                        const descPeer = collabPeers?.find(p => p.activeCell?.key === item.key && p.activeCell?.field === 'description');
                        return (
                          <td
                            data-cell-key={item.key}
                            data-cell-field="description"
                            style={{
                              width: DESC_COL_WIDTH,
                              minWidth: DESC_COL_WIDTH,
                            }}
                            onClick={() => {
                              if (followingPeerName) onStopFollowing?.();
                              setSelectedCell({
                                key: item.key,
                                field: 'description',
                                colIndex: 1,
                                rowIndex: rowIdx,
                              });
                            }}
                            onContextMenu={(e) => handleCellContextMenu(e, item.key, 'description', rowIdx, 1)}
                            className={`py-1.5 px-3 text-xs relative ${isRowSelected
                                ? 'bg-primary/10 dark:bg-primary/20 group-hover:bg-primary/15 dark:group-hover:bg-primary/25'
                                : 'bg-card group-hover:bg-muted hover:!bg-muted'
                              } border-b border-r border-border transition-colors cursor-pointer ${selectedCell?.key === item.key && selectedCell.field === 'description'
                                ? 'outline outline-2 outline-primary outline-offset-[-2px] z-10'
                                : ''
                              }`}
                          >
                            {descPeer && (
                              <div
                                className="absolute inset-0 pointer-events-none z-20 border-2 border-[var(--peer-color)]"
                                style={{ '--peer-color': descPeer.color } as React.CSSProperties}
                              >
                                <span className="absolute top-0 right-0 z-30 px-1.5 py-0.5 text-[9px] leading-none font-medium text-white rounded-bl shadow-xs tracking-tight font-sans whitespace-nowrap bg-[var(--peer-color)]">
                                  {descPeer.name}
                                </span>
                              </div>
                            )}
                            {editingCell?.key === item.key && editingCell.field === 'description' ? (
                              <input
                                ref={inputRef as React.RefObject<HTMLInputElement>}
                                type="text"
                                value={editingCell.value}
                                onChange={e =>
                                  setEditingCell({ ...editingCell, value: e.target.value })
                                }
                                onBlur={handleSaveEdit}
                                onKeyDown={handleKeyDown}
                                placeholder="Context for translators..."
                                className="w-full px-2 py-0.5 bg-background border border-primary rounded text-xs outline-none shadow-2xs text-foreground"
                              />
                            ) : (
                              <div
                                className="min-h-[24px] flex items-center cursor-pointer"
                                onDoubleClick={() => handleStartEdit(item.key, 'description', item.description || '')}
                                title="Double-click to edit context"
                              >
                                <span
                                  className={`truncate text-xs ${item.description
                                    ? 'text-muted-foreground'
                                    : 'text-muted-foreground/40 italic'
                                    }`}
                                >
                                  {item.description || 'Add context...'}
                                </span>
                              </div>
                            )}
                          </td>
                        );
                      })()}

                      {/* Language Translation Cells */}
                      {languages.map((lang, colIdx) => {
                        const val = item[lang] || '';
                        const isZawgyiCell = isZawgyi(val);
                        const isEditing =
                          editingCell?.key === item.key && editingCell.field === lang;
                        const isCellSelected =
                          selectedCell?.key === item.key && selectedCell.field === lang;
                        const isMyanmar = lang === 'my';
                        const isRtl = isRtlLanguage(lang);
                        const isLangFrozen = safeFrozenCount >= colIdx + 2;
                        const isLangLastFrozen = safeFrozenCount === colIdx + 2;
                        const descOffset = showDescription ? DESC_COL_WIDTH : 0;
                        let prevLangsWidth = 0;
                        for (let p = 0; p < colIdx; p++) {
                          prevLangsWidth += getLangColWidth(languages[p]);
                        }
                        const langLeft = isLangFrozen
                          ? ROW_NUM_WIDTH + (isKeyFrozen ? KEY_COL_WIDTH : 0) + descOffset + prevLangsWidth
                          : undefined;

                        const sourceLang = languages.includes('en') ? 'en' : languages[0];
                        const sourceVal = item[sourceLang] || '';
                        const varValidation =
                          lang !== sourceLang && val
                            ? validateVariables(sourceVal, val)
                            : { isValid: true, missingVariables: [], extraVariables: [] };
                        const hasExtraVars = !ignoreExtraVariables && varValidation.extraVariables.length > 0;

                        const hasPrevious =
                          previousValues[item.key]?.[lang] !== undefined &&
                          previousValues[item.key][lang] !== val;

                        const cellPeer = collabPeers?.find(
                          p => p.activeCell?.key === item.key && p.activeCell?.field === lang
                        );

                        return (
                          <td
                            key={lang}
                            data-cell-key={item.key}
                            data-cell-field={lang}
                            dir={isRtl ? 'rtl' : 'ltr'}
                            style={{
                              width: columnWidths[lang],
                              minWidth: getLangColWidth(lang),
                              left: langLeft,
                            }}
                            onClick={() => {
                              if (followingPeerName) onStopFollowing?.();
                              setSelectedCell({
                                key: item.key,
                                field: lang,
                                colIndex: colIdx + (showDescription ? 2 : 1),
                                rowIndex: rowIdx,
                              });
                            }}
                            onContextMenu={(e) =>
                              handleCellContextMenu(
                                e,
                                item.key,
                                lang,
                                rowIdx,
                                colIdx + (showDescription ? 2 : 1)
                              )
                            }
                            className={`py-2 px-3 border-b border-border transition-colors cursor-pointer ${isRowSelected
                                ? 'bg-primary/10 dark:bg-primary/20 group-hover:bg-primary/15 dark:group-hover:bg-primary/25'
                                : !val
                                  ? 'bg-amber-50 dark:bg-amber-950/40 group-hover:bg-amber-100 dark:group-hover:bg-amber-900/40'
                                  : 'bg-card group-hover:bg-muted hover:!bg-muted'
                              } ${isLangFrozen ? 'sticky z-15' : 'relative z-0'} ${getFreezeLineClass(isLangLastFrozen)} ${isCellSelected
                                ? `outline outline-2 outline-primary outline-offset-[-2px] ${isLangFrozen ? 'z-18' : 'z-10'}`
                                : ''
                              }`}
                          >
                            {cellPeer && (
                              <div
                                className="absolute inset-0 pointer-events-none z-20 border-2 border-[var(--peer-color)]"
                                style={{ '--peer-color': cellPeer.color } as React.CSSProperties}
                              >
                                <span
                                  className={`absolute top-0 ${isRtl ? 'left-0 rounded-br' : 'right-0 rounded-bl'
                                    } z-30 px-1.5 py-0.5 text-[9px] leading-none font-medium text-white shadow-xs tracking-tight font-sans whitespace-nowrap bg-[var(--peer-color)]`}
                                >
                                  {cellPeer.name}
                                </span>
                              </div>
                            )}
                            {/* Excel-style Corner Flag for Zawgyi warning */}
                            {isZawgyiCell && (
                              <div
                                className="absolute top-0 left-0 w-0 h-0 border-t-[8px] border-r-[8px] border-t-amber-500 border-r-transparent pointer-events-none z-20"
                                title="Zawgyi font detected"
                              />
                            )}

                            {isEditing ? (
                              <div className="w-full">
                                <textarea
                                  ref={inputRef as React.RefObject<HTMLTextAreaElement>}
                                  dir={isRtl ? 'rtl' : 'ltr'}
                                  value={editingCell.value}
                                  onChange={e =>
                                    setEditingCell({ ...editingCell, value: e.target.value })
                                  }
                                  onBlur={handleSaveEdit}
                                  onKeyDown={handleKeyDown}
                                  rows={Math.max(2, editingCell.value.split('\n').length)}
                                  className={`w-full px-2 py-1 bg-background border-2 border-primary rounded text-sm outline-none shadow-xs resize-y ${isMyanmar ? 'leading-relaxed font-sans' : ''
                                    } ${isRtl ? 'text-right font-sans' : 'text-left'}`}
                                />
                                {isZawgyi(editingCell.value) && (
                                  <div className="mt-1 flex items-center justify-between">
                                    <button
                                      type="button"
                                      onMouseDown={(e) => {
                                        e.preventDefault();
                                        setEditingCell({
                                          ...editingCell,
                                          value: zawgyiToUnicode(editingCell.value),
                                        });
                                      }}
                                      className="inline-flex items-center gap-1 text-xs text-amber-800 dark:text-amber-400 bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 px-1.5 py-0.5 rounded cursor-pointer font-medium transition-colors"
                                      title="Convert to Unicode"
                                    >
                                      <AlertTriangle className="size-2.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                      <span>Convert Zawgyi → Unicode</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div
                                dir={isRtl ? 'rtl' : 'ltr'}
                                className="group/valcell min-h-[26px] flex items-start justify-between gap-1.5"
                                onDoubleClick={() => handleStartEdit(item.key, lang, val)}
                                title="Double-click to edit"
                              >
                                <div
                                  className={`text-sm select-text whitespace-pre-wrap break-words flex-1 ${isMyanmar
                                    ? 'leading-relaxed font-sans text-foreground'
                                    : 'text-foreground'
                                    } ${!val ? 'text-amber-600/70 italic text-xs' : ''} ${isRtl ? 'text-right' : 'text-left'
                                    }`}
                                >
                                  {val ? (
                                    <div className="flex flex-col gap-2">
                                      <div className="flex flex-wrap items-baseline gap-x-0.5 leading-relaxed">
                                        {tokenizeVariables(val).map((tok, i) =>
                                          tok.isVariable ? (
                                            <span
                                              key={i}
                                              className="inline-block px-1 py-0.5 rounded bg-primary/10 text-primary font-mono text-[11px] font-semibold border border-primary/20 align-baseline select-text"
                                              title={`Interpolation Variable: ${tok.text}`}
                                            >
                                              {tok.text}
                                            </span>
                                          ) : (
                                            <span key={i}>{tok.text}</span>
                                          )
                                        )}
                                      </div>

                                      {/* Warning Badges & 1-Click Revert Button */}
                                      {(isZawgyiCell || !varValidation.isValid || hasExtraVars || hasPrevious) && (
                                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                          {hasPrevious && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleRevertCell(item.key, lang);
                                              }}
                                              className="inline-flex items-center gap-1 text-xs font-medium text-primary bg-primary/10 hover:bg-primary/20 border border-primary/30 px-1.5 py-0.5 rounded cursor-pointer transition-colors shadow-2xs select-none"
                                              title={`Revert back to: "${previousValues[item.key][lang]}"`}
                                            >
                                              <Undo2 className="size-2.5 shrink-0" />
                                              <span>Revert</span>
                                            </button>
                                          )}
                                          {isZawgyiCell && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleConvertCellZawgyiToUnicode(item.key, lang);
                                              }}
                                              title="Zawgyi font detected in this cell! Click to convert to Unicode."
                                              className="inline-flex items-center gap-1 text-xs font-semibold bg-amber-500/20 hover:bg-amber-500/35 text-amber-800 dark:text-amber-400 border border-amber-500/40 px-2 py-0.5 rounded-md cursor-pointer transition-all shadow-2xs select-none"
                                            >
                                              <AlertTriangle className="size-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                              <span>Zawgyi (!)</span>
                                            </button>
                                          )}
                                          {!varValidation.isValid && (
                                            <span
                                              className="inline-flex items-center gap-1 text-xs bg-amber-500/15 text-amber-800 dark:text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded font-mono shrink-0 select-none"
                                              title={`Warning: Missing variable(s) from ${sourceLang.toUpperCase()}: ${varValidation.missingVariables.join(', ')}`}
                                            >
                                              <AlertTriangle className="size-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                              <span>Missing {varValidation.missingVariables.join(', ')}</span>
                                            </span>
                                          )}
                                          {hasExtraVars && (
                                            <span
                                              className="inline-flex items-center gap-1 text-xs bg-amber-500/15 text-amber-800 dark:text-amber-400 border border-dashed border-amber-500/40 px-1.5 py-0.5 rounded font-mono shrink-0 select-none"
                                              title={`Warning: Extra variable(s) not in ${sourceLang.toUpperCase()}: ${varValidation.extraVariables.join(', ')}`}
                                            >
                                              <AlertTriangle className="size-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                              <span>Extra {varValidation.extraVariables.join(', ')}</span>
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="flex items-center gap-1 font-sans not-italic text-amber-600 dark:text-amber-400">
                                      <span className="size-1.5 rounded-full bg-amber-500 shrink-0" />
                                      Missing
                                    </span>
                                  )}
                                  {typeof item.maxLength === 'number' && item.maxLength > 0 && val && (
                                    <span
                                      className={`mt-1 inline-flex items-center px-1.5 py-0.5 rounded font-mono text-[10px] font-medium border ${
                                        val.length > item.maxLength
                                          ? 'bg-destructive/15 text-destructive border-destructive/30'
                                          : 'bg-muted text-muted-foreground border-border'
                                      }`}
                                      title={
                                        val.length > item.maxLength
                                          ? `Exceeds max length (${val.length}/${item.maxLength} chars)`
                                          : `Character count (${val.length}/${item.maxLength} chars)`
                                      }
                                    >
                                      {val.length}/{item.maxLength}
                                    </span>
                                  )}
                                </div>
                                <Pencil className="size-3 text-muted-foreground/35 opacity-0 group-hover/valcell:opacity-100 transition-opacity shrink-0 mt-0.5" />
                              </div>
                            )}
                          </td>
                        );
                      })}

                      {/* Custom Row Actions Dropdown Menu (Frozen on Right) */}
                      <RowActionsCell
                        MENU_COL_WIDTH={MENU_COL_WIDTH}
                        handleBulkAiTranslate={handleBulkAiTranslate}
                        handleBulkApprove={handleBulkApprove}
                        handleBulkNeedsReview={handleBulkNeedsReview}
                        handleCopyText={handleCopyText}
                        handleInternalUpdateCell={handleInternalUpdateCell}
                        isRowSelected={isRowSelected}
                        item={item}
                        languages={languages}
                        onDeleteRow={onDeleteRow}
                        onDuplicateRow={onDuplicateRow}
                        onOpenAiTranslate={onOpenAiTranslate}
                        onUpdateContextUrl={onUpdateContextUrl}
                        onUpdateMaxLength={onUpdateMaxLength}
                        onUpdateRowStatus={onUpdateRowStatus}
                        rowNumber={rowNumber}
                        selectedRowKeys={selectedRowKeys}
                        setContextUrlEdit={setContextUrlEdit}
                        setMaxLengthEdit={setMaxLengthEdit}
                      />
                    </tr>
                  );
                })}
                {bottomSpacerHeight > 0 && (
                  <tr style={{ height: bottomSpacerHeight }} aria-hidden="true">
                    <td
                      colSpan={3 + (showDescription ? 1 : 0) + languages.length}
                      className="p-0 border-0 pointer-events-none"
                      aria-label="Spacer row"
                    />
                  </tr>
                )}
              </>
            )}
          </tbody>
        </table>

          {/* Live Multiplayer Peer Cursors */}
          <PeerCursors
            collabPeers={collabPeers}
          />
        </div>

        {items.length === 0 && (
          <div
            aria-label={isFilterEmpty ? 'No matching translation keys' : 'Empty translation grid'}
            className="absolute left-0 right-0 bottom-0 top-11 z-20 flex items-start sm:items-center justify-center overflow-y-auto px-4 py-6 pointer-events-none"
          >
            <div className="pointer-events-auto max-w-md w-full flex flex-col items-center justify-center gap-3 text-center">
              {isFilterEmpty ? (
                <>
                  <div className={`size-14 rounded-2xl flex items-center justify-center shadow-xs ${isMissingOnlyFilter ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-500'}`}>
                    {isMissingOnlyFilter ? (
                      <CheckCircle2 className="size-7 stroke-[1.5]" />
                    ) : (
                      <SearchX className="size-7 stroke-[1.5]" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold tracking-tight text-foreground">
                      {isMissingOnlyFilter ? 'All translations complete' : 'No keys match this filter or search'}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                      {isMissingOnlyFilter
                        ? `No missing translations across ${totalItemCount} keys.`
                        : `${totalItemCount} key${totalItemCount === 1 ? ' is' : 's are'} loaded, but none match ${searchQuery ? `"${searchQuery}"` : 'the active filters'}.`}
                    </p>
                  </div>
                  {onClearFilters && (
                    <Button onClick={onClearFilters} size="sm" className="gap-2 shadow-xs font-semibold h-8 text-xs cursor-pointer mt-2">
                      <RotateCcw className="size-3.5" />
                      {isMissingOnlyFilter ? 'Show All Keys' : 'Clear Filters & Search'}
                    </Button>
                  )}
                </>
              ) : (
                <>
                  <div className="size-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-xs">
                    <KeyRound className="size-7 stroke-[1.5]" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold tracking-tight text-foreground">
                      Empty Translation Grid
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                      No translation keys yet. Add your first key, add target languages, or import existing files to begin.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 mt-2">
                    <Button
                      onClick={onAddRow}
                      size="sm"
                      className="gap-1.5 font-semibold text-xs h-8 shadow-xs cursor-pointer"
                    >
                      <Plus className="size-3.5" />
                      Add First Key
                    </Button>
                    {onOpenAddLanguage && (
                      <Button
                        onClick={onOpenAddLanguage}
                        variant="outline"
                        size="sm"
                        className="gap-1.5 font-medium text-xs h-8 cursor-pointer"
                      >
                        <Globe className="size-3.5 text-primary" />
                        Add Language
                      </Button>
                    )}
                    <Button
                      onClick={onOpenImport}
                      variant="outline"
                      size="sm"
                      className="gap-1.5 font-medium text-xs h-8 cursor-pointer"
                    >
                      <FileUp className="size-3.5 text-muted-foreground" />
                      Upload Translation Files
                    </Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground/80 mt-1">
                    Tip: Press <kbd className="font-mono bg-muted px-1.5 py-0.5 rounded border border-border">Ctrl+V</kbd> to paste tabular cells directly, or drop files anywhere.
                  </p>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Cell Right-Click Context Menu (Custom DropdownMenu Component) */}
      <CellContextMenu
        contextMenu={contextMenu}
        handleConvertCellZawgyiToUnicode={handleConvertCellZawgyiToUnicode}
        handleCopyText={handleCopyText}
        handleInternalUpdateCell={handleInternalUpdateCell}
        handlePasteFromClipboard={handlePasteFromClipboard}
        handleRevertCell={handleRevertCell}
        handleStartEdit={handleStartEdit}
        items={items}
        onDeleteRow={onDeleteRow}
        onDuplicateRow={onDuplicateRow}
        onOpenAiTranslate={onOpenAiTranslate}
        onUpdateRowStatus={onUpdateRowStatus}
        previousValues={previousValues}
        setContextMenu={setContextMenu}
        setCopiedNotification={setCopiedNotification}
        setIcuBuilderTarget={setIcuBuilderTarget}
      />

      {/* Excel Bottom Status Bar with Reset Widths option */}
      <SheetStatusBar
        catalogCount={catalogCount}
        handleResetColumnWidths={handleResetColumnWidths}
        isFilteredSubset={isFilteredSubset}
        items={items}
        languages={languages}
        onAddRow={onAddRow}
        safeFrozenCount={safeFrozenCount}
        setFrozenCount={setFrozenCount}
      />

      {/* Rename Language Column Modal */}
      <RenameLanguageDialog
        onRenameLanguage={onRenameLanguage}
        renameLangTarget={renameLangTarget}
        renameLangValue={renameLangValue}
        setRenameLangTarget={setRenameLangTarget}
        setRenameLangValue={setRenameLangValue}
      />

      {/* Zawgyi to Unicode Conversion Preview Modal */}
      <ZawgyiConvertModal
        open={Boolean(zawgyiModalLang)}
        onOpenChange={open => {
          if (!open) setZawgyiModalLang(null);
        }}
        lang={zawgyiModalLang || ''}
        items={items}
        onConfirm={handleConfirmZawgyiConversion}
      />

      {/* Visual ICU Plural & Select Expression Builder */}
      <IcuBuilderModal
        isOpen={Boolean(icuBuilderTarget)}
        onClose={() => setIcuBuilderTarget(null)}
        initialValue={icuBuilderTarget?.initialValue || ''}
        targetKey={icuBuilderTarget?.key}
        targetField={icuBuilderTarget?.field}
        onInsert={(icuString) => {
          if (icuBuilderTarget) {
            handleInternalUpdateCell(icuBuilderTarget.key, icuBuilderTarget.field, icuString);
            setCopiedNotification('Updated cell with ICU expression');
            setTimeout(() => setCopiedNotification(null), 1500);
          }
        }}
      />

      {/* Floating Bulk Actions Bar when rows are selected */}
      <BulkActionsBar
        handleBulkAiTranslate={handleBulkAiTranslate}
        handleBulkApprove={handleBulkApprove}
        handleBulkDelete={handleBulkDelete}
        handleBulkNeedsReview={handleBulkNeedsReview}
        onOpenAiTranslate={onOpenAiTranslate}
        selectedRowKeys={selectedRowKeys}
        setLastSelectedRowKey={setLastSelectedRowKey}
        setSelectedRowKeys={setSelectedRowKeys}
      />

      {/* Inline Max Length Edit Dialog */}
      <MaxLengthDialog
        maxLengthEdit={maxLengthEdit}
        onUpdateMaxLength={onUpdateMaxLength}
        setMaxLengthEdit={setMaxLengthEdit}
      />

      {/* Inline Context Link Edit Dialog */}
      <ContextLinkDialog
        contextUrlEdit={contextUrlEdit}
        onUpdateContextUrl={onUpdateContextUrl}
        setContextUrlEdit={setContextUrlEdit}
      />
    </div>
  );
};
