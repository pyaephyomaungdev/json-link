import { useState, useMemo, useRef, useEffect, useCallback, lazy, Suspense } from 'react';
import { TranslationItem, RowStatus, GitHubProjectConfig } from '@/types';
import { getInitialTranslations } from '@/data/sampleData';
import { Toolbar } from '@/components/Toolbar';
import { SpreadsheetTable } from '@/components/SpreadsheetTable';
import { AddKeyDialog } from '@/components/AddKeyDialog';
import { AddLanguageDialog } from '@/components/AddLanguageDialog';
import { ExitConfirmDialog } from '@/components/ExitConfirmDialog';
import { CommandPalette, CommandItem } from '@/components/CommandPalette';
import { ConfirmDialog, ConfirmDialogConfig } from '@/components/ConfirmDialog';
import { PwaInstallButton } from '@/components/PwaInstallButton';
import { GithubIcon } from '@/components/GithubIcon';
import { decodeSharePayload, isPayloadEncrypted, ShareProjectData } from '@/lib/shareUrl';
import type { LegalTab } from '@/components/LegalPage';
import type { DiffResult } from '@/components/DiffMergeModal';

// Code-split secondary pages
const DocsPage = lazy(() => import('@/components/DocsPage').then(m => ({ default: m.DocsPage })));
const AboutPage = lazy(() => import('@/components/AboutPage').then(m => ({ default: m.AboutPage })));
const ChangelogPage = lazy(() => import('@/components/ChangelogPage').then(m => ({ default: m.ChangelogPage })));
const LegalPage = lazy(() => import('@/components/LegalPage').then(m => ({ default: m.LegalPage })));
const NotFoundPage = lazy(() => import('@/components/NotFoundPage').then(m => ({ default: m.NotFoundPage })));
const LandingPage = lazy(() => import('@/components/LandingPage').then(m => ({ default: m.LandingPage })));

// Code-split heavy modals and dialogs
const ImportModal = lazy(() => import('@/components/ImportModal').then(m => ({ default: m.ImportModal })));
const ExportModal = lazy(() => import('@/components/ExportModal').then(m => ({ default: m.ExportModal })));
const SaveProjectModal = lazy(() => import('@/components/SaveProjectModal').then(m => ({ default: m.SaveProjectModal })));
const AiTranslateModal = lazy(() => import('@/components/AiTranslateModal').then(m => ({ default: m.AiTranslateModal })));
const FindReplaceModal = lazy(() => import('@/components/FindReplaceModal').then(m => ({ default: m.FindReplaceModal })));
const ScorecardModal = lazy(() => import('@/components/ScorecardModal').then(m => ({ default: m.ScorecardModal })));
const GlossaryModal = lazy(() => import('@/components/GlossaryModal').then(m => ({ default: m.GlossaryModal })));
const LinterModal = lazy(() => import('@/components/LinterModal').then(m => ({ default: m.LinterModal })));
const DiffMergeModal = lazy(() => import('@/components/DiffMergeModal').then(m => ({ default: m.DiffMergeModal })));
const FolderSyncModal = lazy(() => import('@/components/FolderSyncModal').then(m => ({ default: m.FolderSyncModal })));
const GitHubSyncModal = lazy(() => import('@/components/GitHubSyncModal').then(m => ({ default: m.GitHubSyncModal })));
const TranslationMemoryModal = lazy(() => import('@/components/TranslationMemoryModal').then(m => ({ default: m.TranslationMemoryModal })));
const DuplicateFinderModal = lazy(() => import('@/components/DuplicateFinderModal').then(m => ({ default: m.DuplicateFinderModal })));
const IcuTesterModal = lazy(() => import('@/components/IcuTesterModal').then(m => ({ default: m.IcuTesterModal })));
const ShareModal = lazy(() => import('@/components/ShareModal').then(m => ({ default: m.ShareModal })));
const UnlockShareDialog = lazy(() => import('@/components/UnlockShareDialog').then(m => ({ default: m.UnlockShareDialog })));
const LiveCollabModal = lazy(() => import('@/components/LiveCollabModal').then(m => ({ default: m.LiveCollabModal })));
const CollabPinDialog = lazy(() => import('@/components/CollabPinDialog').then(m => ({ default: m.CollabPinDialog })));
const RecentProjectsModal = lazy(() => import('@/components/RecentProjectsModal').then(m => ({ default: m.RecentProjectsModal })));
const ShortcutsModal = lazy(() => import('@/components/ShortcutsModal').then(m => ({ default: m.ShortcutsModal })));
import { useCollabSession } from '@/hooks/useCollabSession';
import {
  CollabPeerUser,
  generateRandomPeerProfile,
} from '@/lib/collabMeta';
import {
  storeDirectoryHandle,
  getStoredDirectoryHandle,
  clearStoredDirectoryHandle,
  verifyDirectoryPermission,
  readTranslationsFromDirectory,
  writeTranslationsToDirectory,
} from '@/lib/fileSystem';
import { upsertMemoryEntry, upsertMemoryEntries } from '@/lib/translationMemory';
import { Logo } from '@/components/Logo';
import { applyDocumentSeo } from '@/seo/applyDocumentSeo';
import { onSameTabLinkClick } from '@/lib/sameTabLink';
import { CollabHeaderControl } from '@/components/CollabHeaderControl';
import { runLocalizationLinter } from '@/lib/linter';
import { isEffectivelyMissing } from '@/lib/variables';
import {
  parseJsonFileWithReport,
  collectKeyCollisions,
  KeyCollisionEntry,
  parseSpreadsheet,
  parseAndroidXml,
  parseIosStrings,
  parseYamlFileWithReport,
  parseArbFile,
  parseXliffFile,
  parsePoFile,
  mergeTranslations,
  localePathFromFile,
  mergeItemSubset,
} from '@/lib/parser';
import { generatePseudoLocaleRecords } from '@/lib/pseudoloc';
import {
  loadLocalDraft,
  loadLocalDraftAsync,
  pickNewerDraft,
  saveLocalDraft,
  clearLocalDraft,
  parseProjectFile,
  isProjectFileEncrypted,
  recordRecentProject,
} from '@/lib/project';
import { useHistory } from '@/hooks/useHistory';
import {
  Moon,
  Sun,
  Sparkles,
  Upload,
  Download,
  FileSpreadsheet,
  Plus,
  AlertCircle,
  Key,
  Globe,
  FolderSync,
  Brain,
  Copy,
  Sliders,
  CheckCircle2,
  Undo2,
  Redo2,
  Save,
  Pencil,
  Replace,
  Activity,
  BookOpen,
  FlaskConical,
  Info,
  ArrowLeft,
  X,
  Lightbulb,
  Star,
  Clock,
  Keyboard,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

const GITHUB_URL = 'https://github.com/pyaephyomaungdev/json-link';

// Helper to get dev base route (e.g. /__jsonlink) when running via Vite dev plugin
function getDevBase(): string {
  if (typeof window === 'undefined') return '';
  const devConfig = (window as any).__JSONLINK_DEV_MODE__;
  if (devConfig?.route) return devConfig.route.replace(/\/+$/, '');
  if (window.location.pathname.startsWith('/__jsonlink')) return '/__jsonlink';
  return '';
}

function translationTablesMatch(
  a: TranslationItem[],
  b: TranslationItem[],
  languages: string[]
): boolean {
  if (a.length !== b.length) return false;
  const other = new Map(b.map(item => [item.key, item]));
  for (const item of a) {
    const match = other.get(item.key);
    if (!match) return false;
    if ((item.description || '') !== (match.description || '')) return false;
    for (const lang of languages) {
      if ((item[lang] ?? '') !== (match[lang] ?? '')) return false;
    }
  }
  return true;
}

function serializeTranslationSnapshot(items: TranslationItem[], languages: string[]): string {
  return JSON.stringify({
    languages,
    items: items.map(item => {
      const row: Record<string, string> = { key: item.key };
      if (item.description) row.description = item.description;
      for (const lang of languages) {
        row[lang] = item[lang] ?? '';
      }
      return row;
    }),
  });
}

function PageLoadingFallback({ isDark }: { isDark: boolean }) {
  return (
    <div className={`h-screen w-full flex items-center justify-center bg-background text-muted-foreground ${isDark ? 'dark' : ''}`}>
      <div className="size-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  );
}

export function App() {
  // Check for auto-saved draft in browser localStorage on initial mount
  const initialDraft = useMemo(() => loadLocalDraft(), []);

  // Use history hook for complete Undo / Redo support (Ctrl+Z / Ctrl+Y)
  const {
    items,
    setWithHistory: setItems,
    setWithoutHistory: setItemsWithoutHistory,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useHistory(initialDraft && Array.isArray(initialDraft.items) ? initialDraft.items : []);

  const [languages, setLanguages] = useState<string[]>(
    initialDraft && Array.isArray(initialDraft.languages) && initialDraft.languages.length > 0
      ? initialDraft.languages
      : ['en', 'my']
  );
  const [projectName, setProjectName] = useState<string>(
    initialDraft && initialDraft.name ? initialDraft.name : 'translations'
  );
  const [githubSyncConfig, setGithubSyncConfig] = useState<GitHubProjectConfig | undefined>(
    initialDraft?.githubSync
  );
  const [isEditingProjectName, setIsEditingProjectName] = useState<boolean>(false);
  const projectNameInputRef = useRef<HTMLInputElement>(null);
  const folderSnapshotRef = useRef<string>('');

  const isDevMode = typeof window !== 'undefined' && Boolean(
    (window as any).__JSONLINK_DEV_MODE__ ||
    window.location.pathname.startsWith('/__jsonlink')
  );

  // Reconcile localStorage + IndexedDB by updatedAt even when a sync LS draft loaded first
  useEffect(() => {
    if (isDevMode) return;
    let cancelled = false;
    loadLocalDraftAsync()
      .then(draft => {
        if (cancelled || !draft) return;
        if (initialDraft && pickNewerDraft(initialDraft, draft) === initialDraft) {
          return;
        }
        if (Array.isArray(draft.items)) {
          setItemsWithoutHistory(draft.items);
        }
        if (Array.isArray(draft.languages) && draft.languages.length > 0) {
          setLanguages(draft.languages);
        }
        if (draft.name) {
          setProjectName(draft.name);
        }
        setGithubSyncConfig(draft.githubSync);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [initialDraft, isDevMode, setItemsWithoutHistory]);

  const [isDevDiskDirty, setIsDevDiskDirty] = useState(false);
  const [isSavingToDevDisk, setIsSavingToDevDisk] = useState(false);
  const isInitialDevLoadRef = useRef(true);

  // Workspace active status (tracks whether user has entered an empty sheet or loaded data)
  const [isWorkspaceActive, setIsWorkspaceActive] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined' && ((window as any).__JSONLINK_DEV_MODE__ || window.location.pathname.startsWith('/__jsonlink'))) {
        return true;
      }
      if (initialDraft && Array.isArray(initialDraft.items) && initialDraft.items.length > 0) {
        return true;
      }
      return sessionStorage.getItem('jsonlink_workspace_active') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      if (isWorkspaceActive) {
        sessionStorage.setItem('jsonlink_workspace_active', 'true');
      } else {
        sessionStorage.removeItem('jsonlink_workspace_active');
      }
    } catch {}
  }, [isWorkspaceActive]);

  // Dev mode: load disk locales, but keep a newer/different browser draft instead of clobbering it
  useEffect(() => {
    if (!isDevMode) return;
    setIsWorkspaceActive(true);

    const devConfig = (window as any).__JSONLINK_DEV_MODE__;
    const apiBase = devConfig?.apiBase || `${window.location.pathname.replace(/\/$/, '')}/api/locales`;
    let cancelled = false;

    Promise.all([
      loadLocalDraftAsync().catch(() => null),
      fetch(apiBase)
        .then(res => res.json())
        .catch(err => {
          console.error('Failed to load locales from Vite dev server:', err);
          return null;
        }),
    ]).then(([draft, data]) => {
      if (cancelled || !data?.success) return;

      const diskLanguages: string[] =
        Array.isArray(data.languages) && data.languages.length > 0 ? data.languages : [];
      const loadedItems: TranslationItem[] = Array.isArray(data.records)
        ? data.records.map((r: any) => {
            const item: TranslationItem = {
              key: r.key,
              status: 'approved',
            };
            for (const l of diskLanguages) {
              item[l] = r[l] ?? '';
            }
            return item;
          })
        : [];

      const draftItems = draft && Array.isArray(draft.items) ? draft.items : [];
      const compareLangs =
        diskLanguages.length > 0 ? diskLanguages : (draft?.languages ?? []);
      const keepDraft =
        draftItems.length > 0 &&
        loadedItems.length > 0 &&
        !translationTablesMatch(draftItems, loadedItems, compareLangs);

      if (keepDraft && draft) {
        setItemsWithoutHistory(draftItems);
        if (Array.isArray(draft.languages) && draft.languages.length > 0) {
          setLanguages(draft.languages);
        } else if (diskLanguages.length > 0) {
          setLanguages(diskLanguages);
        }
        if (draft.name) {
          setProjectName(draft.name);
        }
        setGithubSyncConfig(draft.githubSync);
        setIsDevDiskDirty(true);
      } else {
        if (diskLanguages.length > 0) {
          setLanguages(diskLanguages);
        }
        setItemsWithoutHistory(loadedItems);
        if (data.localesDir) {
          setProjectName(data.localesDir);
        }
        setIsDevDiskDirty(false);
      }

      setTimeout(() => {
        isInitialDevLoadRef.current = false;
      }, 300);
    });

    return () => {
      cancelled = true;
    };
  }, [isDevMode, setItemsWithoutHistory]);

  // Track dev mode unsaved changes to disk
  useEffect(() => {
    if (isDevMode && !isInitialDevLoadRef.current && items.length > 0) {
      setIsDevDiskDirty(true);
    }
  }, [items, languages, isDevMode]);

  const handleSaveToDevDisk = useCallback(async () => {
    if (!isDevMode) return;
    setIsSavingToDevDisk(true);
    try {
      const devConfig = (window as any).__JSONLINK_DEV_MODE__;
      const apiBase = devConfig?.apiBase || `${window.location.pathname.replace(/\/$/, '')}/api/locales`;

      const records = items.map(item => {
        const rec: Record<string, string> = { key: item.key };
        for (const lang of languages) {
          rec[lang] = item[lang] ?? '';
        }
        return rec;
      });

      const res = await fetch(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ records, languages }),
      });
      const data = await res.json();
      if (data.success) {
        setIsDevDiskDirty(false);
      }
    } catch (err) {
      console.error('Error saving to dev disk:', err);
    } finally {
      setIsSavingToDevDisk(false);
    }
  }, [isDevMode, items, languages]);

  // Dev mode: Cmd+S / Ctrl+S saves directly to disk
  useEffect(() => {
    if (!isDevMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveToDevDisk();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDevMode, handleSaveToDevDisk]);

  // Flag to guard against saving back state during Discard & Exit sequence
  const isExitingRef = useRef<boolean>(false);
  // Flag to guard against ghost sample restore when explicitly starting an empty sheet
  const isStartingEmptyRef = useRef<boolean>(false);
  // Timestamp until which all sample auto-restore or bleed-through clicks are blocked
  const exitCooldownUntilRef = useRef<number>(0);

  // Auto-save draft to localStorage & IndexedDB with debounce + lifecycle flush
  useEffect(() => {
    if (isExitingRef.current) {
      clearLocalDraft();
      return;
    }
    if (items.length === 0) {
      clearLocalDraft();
      return;
    }

    const flushDraft = () => {
      saveLocalDraft(projectName, items, languages, githubSyncConfig);
    };

    const draftTimer = setTimeout(flushDraft, 500);
    const recentTimer = setTimeout(() => {
      recordRecentProject({
        format: 'jsonlink',
        version: '1.0.0',
        name: projectName || 'translations',
        updatedAt: new Date().toISOString(),
        languages,
        items,
        ...(githubSyncConfig ? { githubSync: githubSyncConfig } : {}),
      }).catch(() => {});
    }, 3000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        clearTimeout(draftTimer);
        flushDraft();
      }
    };
    const handlePageHide = () => {
      clearTimeout(draftTimer);
      flushDraft();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      clearTimeout(draftTimer);
      clearTimeout(recentTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [items, languages, projectName, githubSyncConfig]);

  // Warn before accidental page reload or tab close when translation data exists
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (items.length > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [items.length]);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNamespace, setSelectedNamespace] = useState('all');
  const [activeFilter, setActiveFilter] = useState<'all' | 'missing'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'needs-review' | 'draft' | 'approved'>('all');
  const [filterMissingLang, setFilterMissingLang] = useState<string | null>(null);

  // Modal dialog states
  const [isAddKeyOpen, setIsAddKeyOpen] = useState(false);
  const [isAddLanguageOpen, setIsAddLanguageOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isExitConfirmOpen, setIsExitConfirmOpen] = useState(false);
  const [isSaveProjectOpen, setIsSaveProjectOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [pendingShareHash, setPendingShareHash] = useState<string | null>(null);
  const [pendingEncryptedFile, setPendingEncryptedFile] = useState<{ name: string; content: string } | null>(null);
  const [isUnlockDialogOpen, setIsUnlockDialogOpen] = useState(false);
  const shareDecodeSeqRef = useRef<number>(0);

  // New Feature Modals
  const [isAiTranslateOpen, setIsAiTranslateOpen] = useState(false);
  const [aiTargetLang, setAiTargetLang] = useState<string | undefined>(undefined);
  const [aiTargetKey, setAiTargetKey] = useState<string | undefined>(undefined);
  const [aiTargetKeys, setAiTargetKeys] = useState<string[] | undefined>(undefined);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isDiffMergeOpen, setIsDiffMergeOpen] = useState(false);
  const [pendingDiff, setPendingDiff] = useState<DiffResult | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogConfig | null>(null);
  const [isFindReplaceOpen, setIsFindReplaceOpen] = useState(false);
  const [findReplaceInitialTab, setFindReplaceInitialTab] = useState<'find' | 'replace'>('find');
  const [isScorecardOpen, setIsScorecardOpen] = useState(false);
  const [isGlossaryOpen, setIsGlossaryOpen] = useState(false);
  const [isLinterOpen, setIsLinterOpen] = useState(false);

  // Modals for new productivity features
  const [isFolderSyncOpen, setIsFolderSyncOpen] = useState(false);
  const [isGitHubSyncOpen, setIsGitHubSyncOpen] = useState(false);
  const [isTranslationMemoryOpen, setIsTranslationMemoryOpen] = useState(false);
  const [isDuplicateFinderOpen, setIsDuplicateFinderOpen] = useState(false);
  const [isIcuTesterOpen, setIsIcuTesterOpen] = useState(false);
  const [isRecentProjectsOpen, setIsRecentProjectsOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);

  // Live WebRTC Collaboration state
  const [isCollabModalOpen, setIsCollabModalOpen] = useState(false);
  const [localPeerProfile, setLocalPeerProfile] = useState<CollabPeerUser>(() => generateRandomPeerProfile());
  const [followingPeerName, setFollowingPeerName] = useState<string | null>(null);

  // Local Folder Direct Sync state
  const [linkedDirHandle, setLinkedDirHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [linkedFolderName, setLinkedFolderName] = useState<string | null>(null);
  const [linkedFolderFormat, setLinkedFolderFormat] = useState<'json' | 'arb' | 'yaml' | 'xml' | 'strings'>('json');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [autoSync, setAutoSync] = useState<boolean>(() => {
    try {
      return localStorage.getItem('jsonlink_auto_sync') === 'true';
    } catch {
      return false;
    }
  });

  // First-open coaching tip state
  const [isCoachingDismissed, setIsCoachingDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('jsonlink_first_open_coaching_dismissed') === 'true';
    } catch {
      return false;
    }
  });

  const handleDismissCoaching = () => {
    setIsCoachingDismissed(true);
    try {
      localStorage.setItem('jsonlink_first_open_coaching_dismissed', 'true');
    } catch {}
  };

  const handleToggleAutoSync = (enabled: boolean) => {
    setAutoSync(enabled);
    try {
      localStorage.setItem('jsonlink_auto_sync', String(enabled));
    } catch {}
  };

  // Optional extra-variable warning suppression preference
  const [ignoreExtraVariables, setIgnoreExtraVariables] = useState<boolean>(() => {
    try {
      return localStorage.getItem('jsonlink_ignore_extra_variables') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleIgnoreExtraVariables = useCallback((ignore: boolean) => {
    setIgnoreExtraVariables(ignore);
    try {
      localStorage.setItem('jsonlink_ignore_extra_variables', String(ignore));
    } catch {}
  }, []);

  // Check for shared workspace in URL hash (#share=...) on initial load
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash;
    if (hash && (hash.startsWith('#share=') || hash.startsWith('#/share='))) {
      const cleanHash = hash.replace(/^#\/?share=/, '');
      const currentSeq = ++shareDecodeSeqRef.current;
      if (isPayloadEncrypted(cleanHash)) {
        // Encrypted workspace: prompt for decryption password
        setPendingShareHash(cleanHash);
        setIsUnlockDialogOpen(true);
      } else {
        decodeSharePayload(cleanHash).then(shared => {
          if (currentSeq !== shareDecodeSeqRef.current) return;
          if (isStartingEmptyRef.current || isExitingRef.current) return;
          if (shared && shared.items && shared.items.length > 0) {
            setIsWorkspaceActive(true);
            setItemsWithoutHistory(shared.items);
            setLanguages(shared.languages);
            setProjectName(shared.projectName);
            // Clean up hash from address bar without reloading
            window.history.replaceState(null, '', window.location.pathname);
          }
        });
      }
    }
  }, [setItemsWithoutHistory]);

  const handleShareUnlocked = (shared: ShareProjectData) => {
    if (shared && shared.items && shared.items.length > 0) {
      setIsWorkspaceActive(true);
      setItemsWithoutHistory(shared.items);
      setLanguages(shared.languages);
      setProjectName(shared.projectName);
      setIsUnlockDialogOpen(false);
      setPendingShareHash(null);
      setPendingEncryptedFile(null);
      if (typeof window !== 'undefined' && window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname);
      }
    }
  };

  // WebRTC Live Collaboration Session Hook
  const {
    collabSession,
    collabPeers,
    collabPassword,
    pendingCollabRoomId,
    collabAuthError,
    isCollabConnecting,
    clearCollabAuthError,
    startCollabSession: handleStartCollabSession,
    endCollabSession: handleEndCollabSession,
    joinCollabWithPin,
    cancelCollabPin,
    handleActiveCellChange,
    handlePointerMove,
    handlePointerLeave,
    handleScroll: handleCollabScroll,
  } = useCollabSession({
    items,
    languages,
    projectName,
    localPeerProfile,
    setLocalPeerProfile,
    onRemoteItemsChange: setItemsWithoutHistory,
    onRemoteLanguagesChange: setLanguages,
    onRemoteProjectNameChange: setProjectName,
    onActivateWorkspace: () => setIsWorkspaceActive(true),
    onDeactivateWorkspace: () => setIsWorkspaceActive(false),
  });

  const handleJumpToPeerCell = useCallback((key: string, field: string) => {
    const rowIdx = items.findIndex(i => i.key === key);
    if (rowIdx !== -1) {
      requestAnimationFrame(() => {
        const cellEl = document.querySelector(
          `[data-cell-key="${CSS.escape(key)}"][data-cell-field="${CSS.escape(field)}"]`
        ) as HTMLElement | null;

        if (cellEl) {
          cellEl.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
            inline: 'center',
          });
          cellEl.click();
        }
      });
    }
  }, [items]);

  // Re-verify stored directory handle on load
  useEffect(() => {
    let mounted = true;
    getStoredDirectoryHandle().then(handle => {
      if (mounted && handle) {
        setLinkedDirHandle(handle);
        setLinkedFolderName(handle.name);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSelectFolder = async () => {
    try {
      if (typeof window === 'undefined' || !(window as any).showDirectoryPicker) {
        setConfirmDialog({
          isOpen: true,
          title: 'Browser Compatibility Notice',
          description: 'The File System Access API is not supported in this browser. Please use Google Chrome, Microsoft Edge, Brave, or Opera.',
          isAlert: true,
          confirmLabel: 'OK',
          onConfirm: () => {},
        });
        return;
      }
      const dirHandle: FileSystemDirectoryHandle = await (window as any).showDirectoryPicker({
        mode: 'readwrite',
      });
      const hasPerm = await verifyDirectoryPermission(dirHandle, true);
      if (!hasPerm) {
        setConfirmDialog({
          isOpen: true,
          title: 'Permission Denied',
          description: 'Permission to write to the selected project folder was denied by your browser.',
          variant: 'destructive',
          isAlert: true,
          confirmLabel: 'OK',
          onConfirm: () => {},
        });
        return;
      }

      await storeDirectoryHandle(dirHandle);
      setLinkedDirHandle(dirHandle);
      setLinkedFolderName(dirHandle.name);

      // Read files from folder
      const result = await readTranslationsFromDirectory(dirHandle);
      if (result.primaryFormat && result.primaryFormat !== 'jsonlink') {
        setLinkedFolderFormat(result.primaryFormat);
      } else {
        setLinkedFolderFormat('json');
      }
      if (result.items.length > 0) {
        setItems(result.items);
        if (result.languages.length > 0) {
          setLanguages(result.languages);
        }
        if (result.projectName) {
          setProjectName(result.projectName);
        }
        folderSnapshotRef.current = serializeTranslationSnapshot(
          result.items,
          result.languages.length > 0 ? result.languages : languages
        );
      }
      setLastSyncedAt(new Date());
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error('Failed to select folder:', err);
      }
    }
  };

  const handleSyncToDisk = useCallback(async () => {
    if (!linkedDirHandle) return;
    setIsSyncing(true);
    try {
      const hasPerm = await verifyDirectoryPermission(linkedDirHandle, true);
      if (!hasPerm) {
        throw new Error('Permission denied');
      }
      await writeTranslationsToDirectory(linkedDirHandle, items, languages, projectName, {
        primaryFormat: linkedFolderFormat,
      });
      folderSnapshotRef.current = serializeTranslationSnapshot(items, languages);
      setLastSyncedAt(new Date());
    } finally {
      setIsSyncing(false);
    }
  }, [linkedDirHandle, items, languages, projectName, linkedFolderFormat]);

  const applyReloadFromDisk = useCallback(async () => {
    if (!linkedDirHandle) return;
    setIsSyncing(true);
    try {
      const hasPerm = await verifyDirectoryPermission(linkedDirHandle, false);
      if (!hasPerm) {
        throw new Error('Permission denied');
      }
      const result = await readTranslationsFromDirectory(linkedDirHandle);
      if (result.primaryFormat && result.primaryFormat !== 'jsonlink') {
        setLinkedFolderFormat(result.primaryFormat);
      }
      if (result.items.length > 0) {
        setItems(result.items);
        if (result.languages.length > 0) {
          setLanguages(result.languages);
        }
        folderSnapshotRef.current = serializeTranslationSnapshot(
          result.items,
          result.languages.length > 0 ? result.languages : languages
        );
      }
      setLastSyncedAt(new Date());
    } finally {
      setIsSyncing(false);
    }
  }, [linkedDirHandle, languages, setItems]);

  const handleReloadFromDisk = useCallback(async (): Promise<boolean> => {
    if (!linkedDirHandle) return false;
    const current = serializeTranslationSnapshot(items, languages);
    if (folderSnapshotRef.current && current !== folderSnapshotRef.current) {
      const confirmed = await new Promise<boolean>(resolve => {
        setConfirmDialog({
          isOpen: true,
          title: 'Reload from disk?',
          description:
            'The spreadsheet has edits that are not in the linked folder. Reloading replaces the current grid with the files on disk.',
          confirmLabel: 'Reload from disk',
          cancelLabel: 'Keep editing',
          variant: 'destructive',
          onConfirm: () => resolve(true),
          onCancel: () => resolve(false),
        });
      });
      if (!confirmed) return false;
    }
    await applyReloadFromDisk();
    return true;
  }, [linkedDirHandle, items, languages, applyReloadFromDisk]);

  const handleDisconnectFolder = async () => {
    await clearStoredDirectoryHandle();
    setLinkedDirHandle(null);
    setLinkedFolderName(null);
    setLinkedFolderFormat('json');
    setLastSyncedAt(null);
    folderSnapshotRef.current = '';
  };

  // Auto-sync debounced (1.5s) to disk when autoSync is enabled
  useEffect(() => {
    if (!autoSync || !linkedDirHandle || items.length === 0) return;
    const timer = setTimeout(() => {
      handleSyncToDisk().catch(e => console.warn('Auto-sync failed:', e));
    }, 1500);
    return () => clearTimeout(timer);
  }, [items, autoSync, linkedDirHandle, handleSyncToDisk]);

  // Debounced linter issue count (300ms) to avoid CPU spikes during fast typing.
  // After the debounce elapses the scan is pushed into idle time when available,
  // so typing remains smooth even mid-scan.
  const [lintIssueCount, setLintIssueCount] = useState<number>(0);
  useEffect(() => {
    if (items.length === 0) {
      setLintIssueCount(0);
      return;
    }
    let idleHandle: number | null = null;
    const timer = setTimeout(() => {
      const compute = () => {
        const report = runLocalizationLinter(items, languages, undefined, { ignoreExtraVariables });
        setLintIssueCount(report.totalIssues);
      };
      if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
        idleHandle = window.requestIdleCallback(compute, { timeout: 1000 });
      } else {
        compute();
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      if (idleHandle !== null) {
        window.cancelIdleCallback(idleHandle);
      }
    };
  }, [items, languages, ignoreExtraVariables]);


  // Theme toggle state with persistent localStorage storage
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const savedTheme = localStorage.getItem('json_link_theme');
      if (savedTheme === 'dark') return true;
      if (savedTheme === 'light') return false;
      return window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)').matches : false;
    } catch {
      return false;
    }
  });

  // Keep document element class and localStorage in sync
  useEffect(() => {
    try {
      if (isDark) {
        document.documentElement.classList.add('dark');
        localStorage.setItem('json_link_theme', 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('json_link_theme', 'light');
      }
    } catch (e) {
      console.warn('Failed to save theme to localStorage', e);
    }
  }, [isDark]);

  const toggleTheme = () => {
    setIsDark(prev => !prev);
  };

  // Helper to determine the logical route from the URL pathname
  type AppRoute = 'app' | 'about' | 'docs' | 'changelog' | 'privacy' | 'terms' | 'cookies' | 'not-found';
  const resolveRouteFromPath = (pathname: string): AppRoute => {
    const devBase = getDevBase();
    let path = pathname.replace(/\/+$/, '');
    if (devBase && (path === devBase || path.startsWith(`${devBase}/`))) {
      path = path.slice(devBase.length).replace(/\/+$/, '');
    }
    if (path === '/about') return 'about';
    if (path === '/docs') return 'docs';
    if (path === '/changelog') return 'changelog';
    if (path === '/privacy') return 'privacy';
    if (path === '/terms') return 'terms';
    if (path === '/cookies') return 'cookies';
    if (path === '' || path === '/') return 'app';
    return 'not-found';
  };

  // Simple path-based routing: /about, /docs, /privacy, /terms, /cookies render dedicated pages
  const [route, setRoute] = useState<AppRoute>(() => {
    return resolveRouteFromPath(typeof window !== 'undefined' ? window.location.pathname : '/');
  });

  useEffect(() => {
    const onPopState = () => {
      setRoute(resolveRouteFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const path = route === 'app' ? '/' : route === 'not-found' ? '/404' : `/${route}`;
    applyDocumentSeo(path);
  }, [route]);

  const openAbout = () => {
    const devBase = getDevBase();
    const target = devBase ? `${devBase}/about` : '/about';
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setRoute('about');
  };

  const closeAbout = () => {
    const devBase = getDevBase();
    const target = devBase ? `${devBase}/` : '/';
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setRoute('app');
  };

  const openDocs = () => {
    const devBase = getDevBase();
    const target = devBase ? `${devBase}/docs` : '/docs';
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setRoute('docs');
  };

  const closeDocs = () => {
    const devBase = getDevBase();
    const target = devBase ? `${devBase}/` : '/';
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setRoute('app');
  };

  const openChangelog = () => {
    const devBase = getDevBase();
    const target = devBase ? `${devBase}/changelog` : '/changelog';
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setRoute('changelog');
  };

  const closeChangelog = () => {
    const devBase = getDevBase();
    const target = devBase ? `${devBase}/` : '/';
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setRoute('app');
  };

  const openLegal = (tab: LegalTab = 'privacy') => {
    const devBase = getDevBase();
    const target = devBase ? `${devBase}/${tab}` : `/${tab}`;
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setRoute(tab);
  };

  const closeLegal = () => {
    const devBase = getDevBase();
    const target = devBase ? `${devBase}/` : '/';
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setRoute('app');
  };

  const closeNotFound = () => {
    const devBase = getDevBase();
    const target = devBase ? `${devBase}/` : '/';
    window.history.pushState({}, '', target);
    setRoute('app');
  };

  const isAnyModalOpen =
    isAddKeyOpen ||
    isAddLanguageOpen ||
    isImportOpen ||
    isExportOpen ||
    isExitConfirmOpen ||
    isSaveProjectOpen ||
    isShareModalOpen ||
    isUnlockDialogOpen ||
    isAiTranslateOpen ||
    isCommandPaletteOpen ||
    isDiffMergeOpen ||
    Boolean(confirmDialog?.isOpen) ||
    isFindReplaceOpen ||
    isScorecardOpen ||
    isGlossaryOpen ||
    isLinterOpen ||
    isFolderSyncOpen ||
    isGitHubSyncOpen ||
    isTranslationMemoryOpen ||
    isDuplicateFinderOpen ||
    isIcuTesterOpen ||
    isRecentProjectsOpen ||
    isShortcutsOpen;

  // Keyboard shortcuts: Cmd+K / Ctrl+K for Command Palette, Ctrl+Z / Ctrl+Y for Undo / Redo, Cmd+H for Find & Replace, ? for Shortcuts
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // If any modal or dialog is open, do not execute global grid shortcuts
      if (isAnyModalOpen) return;

      // Keyboard Shortcuts Cheat Sheet: '?' or Cmd+/ or Ctrl+/
      if (
        (e.key === '?' && !e.metaKey && !e.ctrlKey) ||
        ((e.metaKey || e.ctrlKey) && e.key === '/')
      ) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        const isTyping = tag === 'input' || tag === 'textarea';
        if (!isTyping) {
          e.preventDefault();
          setIsShortcutsOpen(prev => !prev);
          return;
        }
      }

      // Command Palette: Ctrl+K or Cmd+K
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
        return;
      }

      // Find: Ctrl+F or Cmd+F
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindReplaceInitialTab('find');
        setIsFindReplaceOpen(true);
        return;
      }

      // Replace: Ctrl+H or Cmd+H
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setFindReplaceInitialTab('replace');
        setIsFindReplaceOpen(true);
        return;
      }

      // Check if user is typing in an input or textarea
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea';
      if (isTyping) return;

      // Undo: Cmd+Z or Ctrl+Z (without shift)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }

      // Redo: Cmd+Shift+Z or Ctrl+Y or Ctrl+Shift+Z
      if (
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && e.shiftKey) ||
        (e.ctrlKey && e.key.toLowerCase() === 'y')
      ) {
        e.preventDefault();
        redo();
        return;
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [undo, redo, isAnyModalOpen]);

  // When clicking logo, if user has data in table or active workspace, prompt to save/exit (regular web only)
  const handleLogoClick = () => {
    if (isDevMode) return;
    if (items.length > 0 || isWorkspaceActive) {
      setIsExitConfirmOpen(true);
    }
  };

  // Reset to empty home screen when exit confirmed
  const handleConfirmExit = () => {
    isExitingRef.current = true;
    exitCooldownUntilRef.current = Date.now() + 1200; // Block sample restoration for 1200ms
    setIsWorkspaceActive(false);
    clearLocalDraft();
    try {
      localStorage.removeItem('jsonlink_current_project');
      localStorage.removeItem('json-link-draft');
      localStorage.removeItem('jsonlink_draft');
      sessionStorage.removeItem('jsonlink_current_project');
      sessionStorage.removeItem('json-link-draft');
      sessionStorage.removeItem('jsonlink_draft');
      sessionStorage.removeItem('jsonlink_workspace_active');
      sessionStorage.setItem('jsonlink_user_discarded', 'true');
    } catch {}

    // Close all open dialogs & modals to prevent stale modal flashing
    setIsExitConfirmOpen(false);
    setIsSaveProjectOpen(false);
    setIsShareModalOpen(false);
    setIsImportOpen(false);
    setIsExportOpen(false);
    setIsAiTranslateOpen(false);
    setIsDiffMergeOpen(false);
    setPendingDiff(null);
    setConfirmDialog(null);
    setIsFindReplaceOpen(false);
    setIsScorecardOpen(false);
    setIsGlossaryOpen(false);
    setIsLinterOpen(false);
    setIsFolderSyncOpen(false);
    setIsTranslationMemoryOpen(false);
    setIsDuplicateFinderOpen(false);
    setIsIcuTesterOpen(false);
    setIsCommandPaletteOpen(false);
    setIsAddKeyOpen(false);
    setIsAddLanguageOpen(false);
    setIsUnlockDialogOpen(false);
    setIsCollabModalOpen(false);
    handleEndCollabSession();
    setPendingShareHash(null);
    setPendingEncryptedFile(null);
    shareDecodeSeqRef.current += 1;
    if (typeof window !== 'undefined' && window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname);
    }

    setItemsWithoutHistory([]);
    setLanguages(['en', 'my']);
    setProjectName('translations');
    setGithubSyncConfig(undefined);
    setSearchQuery('');
    setSelectedNamespace('all');
    setActiveFilter('all');
    setStatusFilter('all');
    setFilterMissingLang(null);

    // Keep exiting guard active across animation and render settle period,
    // ensuring draft stays completely cleared and no click bleed-through restores sample data.
    setTimeout(() => {
      clearLocalDraft();
      isExitingRef.current = false;
    }, 1200);
  };

  // Helper to compute Diff between current items and incoming items
  const computeDiffResult = useCallback(
    (incomingItems: TranslationItem[], incomingLangs: string[]): DiffResult => {
      const currentMap = new Map<string, TranslationItem>();
      items.forEach(i => currentMap.set(i.key, i));

      const newKeys: TranslationItem[] = [];
      const modifiedKeys: {
        key: string;
        oldItem: TranslationItem;
        newItem: TranslationItem;
        changedLangs: string[];
      }[] = [];
      let unchangedCount = 0;

      const mergedLangs = Array.from(new Set([...languages, ...incomingLangs]));

      incomingItems.forEach(incItem => {
        if (!currentMap.has(incItem.key)) {
          newKeys.push(incItem);
        } else {
          const oldItem = currentMap.get(incItem.key)!;
          const changedLangs: string[] = [];

          for (const l of incomingLangs) {
            const incVal = (incItem[l] || '').trim();
            const oldVal = (oldItem[l] || '').trim();
            if (incVal && incVal !== oldVal) {
              changedLangs.push(l);
            }
          }

          const incDesc = (incItem.description || '').trim();
          const oldDesc = (oldItem.description || '').trim();
          if (incDesc !== '' && incDesc !== oldDesc) {
            changedLangs.push('description');
          }

          if (changedLangs.length > 0) {
            modifiedKeys.push({
              key: incItem.key,
              oldItem,
              newItem: incItem,
              changedLangs,
            });
          } else {
            unchangedCount++;
          }
        }
      });

      return {
        newKeys,
        modifiedKeys,
        unchangedCount,
        allIncomingLanguages: mergedLangs,
        incomingItems,
      };
    },
    [items, languages]
  );

  // Apply diff merge decision
  const handleConfirmMerge = (mode: 'merge' | 'add-only' | 'replace') => {
    if (!pendingDiff) return;

    if (pendingDiff.isFreshWorkspace) {
      setIsWorkspaceActive(true);
    }

    if (mode === 'replace') {
      setItems(pendingDiff.incomingItems);
      setLanguages(pendingDiff.allIncomingLanguages);
    } else if (mode === 'add-only') {
      const combined = [...items, ...pendingDiff.newKeys];
      setItems(combined);
      setLanguages(pendingDiff.allIncomingLanguages);
    } else {
      // Merge & Update
      const map = new Map<string, TranslationItem>();
      items.forEach(it => map.set(it.key, { ...it }));

      pendingDiff.incomingItems.forEach(incoming => {
        if (!map.has(incoming.key)) {
          map.set(incoming.key, { ...incoming });
        } else {
          const current = map.get(incoming.key)!;
          for (const l of pendingDiff.allIncomingLanguages) {
            if (incoming[l] !== undefined && incoming[l] !== '') {
              current[l] = incoming[l];
            }
          }
          if (incoming.description && incoming.description.trim()) {
            current.description = incoming.description;
          }
          if (incoming.status) {
            current.status = incoming.status;
          }
        }
      });

      setItems(Array.from(map.values()));
      setLanguages(pendingDiff.allIncomingLanguages);
    }

    setIsDiffMergeOpen(false);
    setPendingDiff(null);
  };

  // Direct file drop handler on hero area
  const handleDirectFiles = async (fileList: FileList | File[]) => {
    isExitingRef.current = false;
    let incomingItems: TranslationItem[] = [];
    let incomingLanguages: string[] = [];
    const parsedJsonSources: Array<{
      name: string;
      sourcesByLang: Record<string, Record<string, KeyCollisionEntry[]>>;
    }> = [];

    try {
      if (fileList.length > 0) {
        const firstFile = fileList[0];
        const baseName = firstFile.name.replace(/\.[^/.]+$/, '');
        if (baseName) {
          setProjectName(baseName);
        }
      }

      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        const ext = file.name.split('.').pop()?.toLowerCase();

        if (ext === 'jsonlink') {
          const text = await file.text();
          if (isProjectFileEncrypted(text)) {
            setPendingEncryptedFile({ name: file.name, content: text });
            setIsUnlockDialogOpen(true);
            return;
          }
          try {
            const project = parseProjectFile(text);
            if (project.items && project.items.length > 0) {
              if (incomingItems.length === 0) {
                incomingItems = project.items;
                incomingLanguages = project.languages || ['en', 'my'];
                if (project.name) setProjectName(project.name);
                setGithubSyncConfig(project.githubSync);
                continue;
              } else {
                for (const l of (project.languages || [])) {
                  if (!incomingLanguages.includes(l)) incomingLanguages.push(l);
                }
                const existingMap = new Map(incomingItems.map(it => [it.key, it]));
                for (const projItem of project.items) {
                  if (existingMap.has(projItem.key)) {
                    const existing = existingMap.get(projItem.key)!;
                    Object.assign(existing, projItem);
                  } else {
                    incomingItems.push({ ...projItem });
                    existingMap.set(projItem.key, projItem);
                  }
                }
                continue;
              }
            }
          } catch { }
          const parsed = parseJsonFileWithReport(text, file.name);
          parsedJsonSources.push({ name: file.name, sourcesByLang: parsed.sourcesByLang });
          const res = mergeTranslations(incomingItems, incomingLanguages, parsed.data);
          incomingItems = res.items;
          incomingLanguages = res.languages;
        } else if (ext === 'json') {
          const text = await file.text();
          if (isProjectFileEncrypted(text)) {
            setPendingEncryptedFile({ name: file.name, content: text });
            setIsUnlockDialogOpen(true);
            return;
          }
          if (text.includes('"format"') && text.includes('"jsonlink"')) {
            try {
              const project = parseProjectFile(text);
              if (project.items && project.items.length > 0) {
                if (incomingItems.length === 0) {
                  incomingItems = project.items;
                  incomingLanguages = project.languages || ['en', 'my'];
                  if (project.name) setProjectName(project.name);
                  setGithubSyncConfig(project.githubSync);
                  continue;
                } else {
                  for (const l of (project.languages || [])) {
                    if (!incomingLanguages.includes(l)) incomingLanguages.push(l);
                  }
                  const existingMap = new Map(incomingItems.map(it => [it.key, it]));
                  for (const projItem of project.items) {
                    if (existingMap.has(projItem.key)) {
                      const existing = existingMap.get(projItem.key)!;
                      Object.assign(existing, projItem);
                    } else {
                      incomingItems.push({ ...projItem });
                      existingMap.set(projItem.key, projItem);
                    }
                  }
                  continue;
                }
              }
            } catch { }
          }
          const parsed = parseJsonFileWithReport(text, file.name);
          parsedJsonSources.push({ name: file.name, sourcesByLang: parsed.sourcesByLang });
          const res = mergeTranslations(incomingItems, incomingLanguages, parsed.data);
          incomingItems = res.items;
          incomingLanguages = res.languages;
        } else if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
          const buffer = await file.arrayBuffer();
          const parsed = await parseSpreadsheet(buffer);
          if (incomingItems.length === 0) {
            incomingItems = parsed.items;
            incomingLanguages = parsed.languages;
          } else {
            for (const l of parsed.languages) {
              if (!incomingLanguages.includes(l)) incomingLanguages.push(l);
            }
            const existingMap = new Map(incomingItems.map(it => [it.key, it]));
            for (const item of parsed.items) {
              if (!existingMap.has(item.key)) {
                incomingItems.push({ ...item });
                existingMap.set(item.key, item);
              } else {
                const target = existingMap.get(item.key)!;
                for (const l of parsed.languages) {
                  if (item[l] !== undefined && item[l] !== '') {
                    target[l] = item[l];
                  }
                }
                if (item.description && !target.description) {
                  target.description = item.description;
                }
              }
            }
          }
        } else if (ext === 'xml') {
          const text = await file.text();
          const parsed = parseAndroidXml(text, localePathFromFile(file));
          const res = mergeTranslations(incomingItems, incomingLanguages, parsed);
          incomingItems = res.items;
          incomingLanguages = res.languages;
        } else if (ext === 'strings') {
          const text = await file.text();
          const parsed = parseIosStrings(text, localePathFromFile(file));
          const res = mergeTranslations(incomingItems, incomingLanguages, parsed);
          incomingItems = res.items;
          incomingLanguages = res.languages;
        } else if (ext === 'yaml' || ext === 'yml') {
          const text = await file.text();
          const parsed = parseYamlFileWithReport(text, file.name);
          parsedJsonSources.push({ name: file.name, sourcesByLang: parsed.sourcesByLang });
          const res = mergeTranslations(incomingItems, incomingLanguages, parsed.data);
          incomingItems = res.items;
          incomingLanguages = res.languages;
        } else if (ext === 'arb') {
          const text = await file.text();
          const parsed = parseArbFile(text, file.name);
          if (incomingItems.length === 0) {
            incomingItems = parsed.items;
            incomingLanguages = parsed.languages;
          } else {
            for (const l of parsed.languages) {
              if (!incomingLanguages.includes(l)) incomingLanguages.push(l);
            }
            const existingMap = new Map(incomingItems.map(it => [it.key, it]));
            for (const item of parsed.items) {
              if (!existingMap.has(item.key)) {
                incomingItems.push({ ...item });
                existingMap.set(item.key, item);
              } else {
                const target = existingMap.get(item.key)!;
                for (const l of parsed.languages) {
                  if (item[l] !== undefined && item[l] !== '') {
                    target[l] = item[l];
                  }
                }
                if (item.description && !target.description) {
                  target.description = item.description;
                }
              }
            }
          }
        } else if (ext === 'xlf' || ext === 'xliff') {
          const text = await file.text();
          const parsed = parseXliffFile(text, file.name);
          const res = mergeTranslations(incomingItems, incomingLanguages, parsed);
          incomingItems = res.items;
          incomingLanguages = res.languages;
        } else if (ext === 'po' || ext === 'pot') {
          const text = await file.text();
          const parsed = parsePoFile(text, file.name);
          const res = mergeTranslations(incomingItems, incomingLanguages, parsed);
          incomingItems = res.items;
          incomingLanguages = res.languages;
        }
      }

      const keyCollisions = collectKeyCollisions(parsedJsonSources);

      if (items.length === 0 && keyCollisions.length === 0) {
        // Direct initial load
        setIsWorkspaceActive(true);
        setItems(incomingItems);
        setLanguages(incomingLanguages);
      } else {
        // Show Diff & Merge preview modal (or fresh-workspace collision preview)
        const diff = computeDiffResult(incomingItems, incomingLanguages);
        setPendingDiff({
          ...diff,
          keyCollisions,
          ...(items.length === 0 ? { isFreshWorkspace: true } : {}),
        });
        setIsDiffMergeOpen(true);
      }
    } catch (err: any) {
      setConfirmDialog({
        isOpen: true,
        title: 'File Import Error',
        description: err?.message || 'Error parsing uploaded files. Please check the file format and try again.',
        variant: 'destructive',
        isAlert: true,
        confirmLabel: 'OK',
        onConfirm: () => { },
      });
    }
  };

  // Extract namespace list from keys
  const namespaces = useMemo(() => {
    const nsSet = new Set<string>();
    for (const item of items) {
      if (item.key.includes('.')) {
        nsSet.add(item.key.split('.')[0]);
      } else {
        const match = item.key.match(/^([a-z]+)[A-Z]/);
        if (match && match[1].length >= 3) {
          nsSet.add(match[1]);
        }
      }
    }
    return Array.from(nsSet).sort((a, b) => a.localeCompare(b));
  }, [items]);

  // Filtered items based on search, namespace, missing filter, status filter, and column missing filter
  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const sourceLang = languages.includes('en') ? 'en' : languages[0];

    return items.filter(item => {
      const sourceText = item[sourceLang];

      // Global Missing filter — blank OR placeholder-only (AI-variable-only) counts as missing
      if (activeFilter === 'missing') {
        const hasMissing = languages.some(lang => isEffectivelyMissing(item[lang], sourceText));
        if (!hasMissing) return false;
      }

      // Specific Column Missing filter (from column header badge)
      if (filterMissingLang) {
        const isMissingInLang = isEffectivelyMissing(item[filterMissingLang], sourceText);
        if (!isMissingInLang) return false;
      }

      // Review status filter
      if (statusFilter !== 'all') {
        const itemStatus = item.status || 'draft';
        if (itemStatus !== statusFilter) return false;
      }

      // Namespace filter
      if (selectedNamespace !== 'all') {
        const matchesNamespace =
          item.key.startsWith(`${selectedNamespace}.`) ||
          item.key.startsWith(selectedNamespace);
        if (!matchesNamespace) return false;
      }

      // Search query across key and all language texts
      if (query) {
        const keyMatch = item.key.toLowerCase().includes(query);
        const valueMatch = languages.some(lang =>
          (item[lang] || '').toLowerCase().includes(query)
        );
        if (!keyMatch && !valueMatch) return false;
      }

      return true;
    });
  }, [items, languages, searchQuery, selectedNamespace, activeFilter, statusFilter, filterMissingLang]);

  // Auto-clear column missing filter if the filtered language has 0 missing keys left
  useEffect(() => {
    if (!filterMissingLang) return;
    const sourceLang = languages.includes('en') ? 'en' : languages[0];
    const stillHasMissing = items.some(item =>
      isEffectivelyMissing(item[filterMissingLang], item[sourceLang])
    );
    if (!stillHasMissing) {
      setFilterMissingLang(null);
    }
  }, [items, filterMissingLang, languages]);

  // Handlers for cell editing and status
  const handleUpdateCell = (key: string, lang: string, value: string) => {
    setItems(
      items.map(item => {
        if (item.key !== key) return item;
        const sourceLang = languages[0] || 'en';
        if (lang !== sourceLang && item[sourceLang] && value.trim()) {
          try {
            upsertMemoryEntry(item[sourceLang]!, sourceLang, lang, value.trim());
          } catch {}
        }
        return { ...item, [lang]: value };
      })
    );
  };

  const handleUpdateRowStatus = (key: string, status: RowStatus) => {
    const sourceLang = languages[0] || 'en';
    const tmBatch: Array<{ sourceText: string; sourceLang: string; targetLang: string; targetText: string }> = [];

    setItems(
      items.map(item => {
        if (item.key !== key) return item;
        if (status === 'approved') {
          const srcText = item[sourceLang];
          if (srcText) {
            for (const lang of languages) {
              if (lang !== sourceLang && item[lang]) {
                tmBatch.push({ sourceText: srcText, sourceLang, targetLang: lang, targetText: item[lang]! });
              }
            }
          }
        }
        return { ...item, status };
      })
    );

    if (tmBatch.length > 0) {
      try {
        upsertMemoryEntries(tmBatch);
      } catch {}
    }
  };

  const handleBulkUpdateStatus = (keys: string[], status: RowStatus) => {
    const keySet = new Set(keys);
    const sourceLang = languages[0] || 'en';
    const tmBatch: Array<{ sourceText: string; sourceLang: string; targetLang: string; targetText: string }> = [];

    setItems(
      items.map(item => {
        if (!keySet.has(item.key)) return item;
        if (status === 'approved') {
          const srcText = item[sourceLang];
          if (srcText) {
            for (const lang of languages) {
              if (lang !== sourceLang && item[lang]) {
                tmBatch.push({ sourceText: srcText, sourceLang, targetLang: lang, targetText: item[lang]! });
              }
            }
          }
        }
        return { ...item, status };
      })
    );

    if (tmBatch.length > 0) {
      try {
        upsertMemoryEntries(tmBatch);
      } catch {}
    }
  };

  const handleBulkDeleteRows = (keys: string[]) => {
    const keySet = new Set(keys);
    setItems(items.filter(item => !keySet.has(item.key)));
  };

  const handleUpdateKey = (oldKey: string, newKey: string) => {
    const trimmed = newKey.trim();
    if (!trimmed || trimmed === oldKey) return;
    if (items.some(item => item.key === trimmed)) {
      setConfirmDialog({
        isOpen: true,
        title: 'Duplicate Key',
        description: `A translation key named "${trimmed}" already exists. Please use a unique key.`,
        variant: 'warning',
        isAlert: true,
        confirmLabel: 'OK',
        onConfirm: () => { },
      });
      return;
    }
    setItems(
      items.map(item => (item.key === oldKey ? { ...item, key: trimmed } : item))
    );
  };

  const handleUpdateMaxLength = (key: string, maxLength?: number) => {
    setItems(
      items.map(item => {
        if (item.key !== key) return item;
        if (typeof maxLength === 'number' && maxLength > 0) {
          return { ...item, maxLength };
        }
        const { maxLength: _removed, ...rest } = item;
        return rest as TranslationItem;
      })
    );
  };

  const handleUpdateContextUrl = (key: string, contextUrl?: string) => {
    setItems(
      items.map(item => {
        if (item.key !== key) return item;
        if (contextUrl) {
          return { ...item, contextUrl };
        }
        const { contextUrl: _removed, ...rest } = item;
        return rest as TranslationItem;
      })
    );
  };

  const handleDeleteRow = (key: string) => {
    setItems(items.filter(item => item.key !== key));
  };

  const handleDuplicateRow = (item: TranslationItem) => {
    let copyIndex = 1;
    let newKey = `${item.key}_copy`;
    while (items.some(i => i.key === newKey)) {
      copyIndex++;
      newKey = `${item.key}_copy_${copyIndex}`;
    }
    const duplicated: TranslationItem = { ...item, key: newKey };
    setItems([duplicated, ...items]);
  };

  const handleBatchUpdate = (updatedSubset: TranslationItem[]) => {
    setItems(mergeItemSubset(items, updatedSubset));
  };

  const handleDeleteLanguage = (langToDelete: string) => {
    if (languages.length <= 1) {
      setConfirmDialog({
        isOpen: true,
        title: 'Cannot Delete Column',
        description: 'You must have at least one language column in your spreadsheet.',
        variant: 'warning',
        isAlert: true,
        confirmLabel: 'Understood',
        onConfirm: () => { },
      });
      return;
    }

    setConfirmDialog({
      isOpen: true,
      title: 'Delete Language Column',
      description: (
        <span>
          Are you sure you want to delete the column <strong className="font-mono text-foreground font-semibold">"{langToDelete.toUpperCase()}"</strong>? All translations in this column will be permanently removed.
        </span>
      ),
      confirmLabel: 'Delete Column',
      cancelLabel: 'Cancel',
      variant: 'destructive',
      onConfirm: () => {
        setLanguages(prev => prev.filter(l => l !== langToDelete));
        setItems(
          items.map(item => {
            const updated = { ...item };
            delete updated[langToDelete];
            return updated;
          })
        );
      },
    });
  };

  const handleRenameLanguage = (oldLang: string, newLang: string) => {
    const trimmedNew = newLang.trim().toLowerCase();
    if (!trimmedNew || trimmedNew === oldLang.toLowerCase()) return;
    if (languages.includes(trimmedNew)) {
      setConfirmDialog({
        isOpen: true,
        title: 'Language Already Exists',
        description: `Language column "${trimmedNew.toUpperCase()}" already exists in the spreadsheet.`,
        variant: 'warning',
        isAlert: true,
        confirmLabel: 'OK',
        onConfirm: () => { },
      });
      return;
    }
    setLanguages(prev => prev.map(l => (l === oldLang ? trimmedNew : l)));
    setItems(
      items.map(item => {
        const updated = { ...item };
        if (oldLang in updated) {
          updated[trimmedNew] = updated[oldLang];
          delete updated[oldLang];
        }
        return updated;
      })
    );
  };

  const handleAddKey = (
    newKey: string,
    values: Record<string, string>,
    description?: string,
    maxLength?: number,
    contextUrl?: string
  ) => {
    const newItem: TranslationItem = { key: newKey };
    for (const lang of languages) {
      newItem[lang] = values[lang] || '';
    }
    if (description?.trim()) {
      newItem.description = description.trim();
    }
    if (typeof maxLength === 'number' && maxLength > 0) {
      newItem.maxLength = maxLength;
    }
    if (contextUrl?.trim()) {
      newItem.contextUrl = contextUrl.trim();
    }
    setItems([newItem, ...items]);
  };

  const handleAddLanguage = (langCode: string) => {
    if (!languages.includes(langCode)) {
      setLanguages(prev => [...prev, langCode]);
      setItems(
        items.map(item => ({
          ...item,
          [langCode]: item[langCode] || '',
        }))
      );
    }
  };

  const handleImportComplete = (newItems: TranslationItem[], newLanguages: string[]) => {
    isExitingRef.current = false;
    setIsWorkspaceActive(true);
    if (items.length === 0) {
      setItems(newItems);
      setLanguages(newLanguages);
    } else {
      const diff = computeDiffResult(newItems, newLanguages);
      setPendingDiff(diff);
      setIsDiffMergeOpen(true);
    }
  };

  const handleStartEmptySheet = () => {
    isExitingRef.current = false;
    isStartingEmptyRef.current = true;
    shareDecodeSeqRef.current += 1; // Invalidate any in-flight share decode

    // Clean hash from URL immediately so it never re-triggers or leaks
    if (typeof window !== 'undefined' && window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname);
    }

    // Dismiss any pending share or encrypted file modal
    setPendingShareHash(null);
    setPendingEncryptedFile(null);
    setIsUnlockDialogOpen(false);

    // Prevent immediate click-through ghost taps for 600ms
    exitCooldownUntilRef.current = Date.now() + 600;
    setTimeout(() => {
      isStartingEmptyRef.current = false;
    }, 600);

    clearLocalDraft();
    try {
      sessionStorage.removeItem('jsonlink_user_discarded');
      sessionStorage.setItem('jsonlink_workspace_active', 'true');
      localStorage.removeItem('jsonlink_current_project');
      localStorage.removeItem('json-link-draft');
      localStorage.removeItem('jsonlink_draft');
    } catch {}

    // Explicitly ensure no dialog is open
    setIsAddKeyOpen(false);
    setIsWorkspaceActive(true);
    setItemsWithoutHistory([]);
    setLanguages(['en', 'my']);
    setProjectName('translations');
    setGithubSyncConfig(undefined);
    setSearchQuery('');
    setSelectedNamespace('all');
    setActiveFilter('all');
    setStatusFilter('all');
    setFilterMissingLang(null);
  };

  const loadSampleCatalog = (recordHistory: boolean) => {
    if (isExitingRef.current || isStartingEmptyRef.current || Date.now() < exitCooldownUntilRef.current) return;
    isExitingRef.current = false;
    try {
      sessionStorage.removeItem('jsonlink_user_discarded');
    } catch {}
    setIsWorkspaceActive(true);
    const sample = getInitialTranslations();
    if (recordHistory) {
      setItems(sample.items);
    } else {
      setItemsWithoutHistory(sample.items);
    }
    setLanguages(sample.languages);
    setProjectName('sample-app');
    setGithubSyncConfig(undefined);
    setSearchQuery('');
    setSelectedNamespace('all');
    setActiveFilter('all');
    setStatusFilter('all');
    setFilterMissingLang(null);
  };

  const handleResetToSample = () => {
    loadSampleCatalog(false);
  };

  const handleResetToSampleFromStudio = () => {
    setConfirmDialog({
      isOpen: true,
      title: 'Reset to Sample Catalog',
      description:
        'This replaces every key in the current spreadsheet with the 32-key sample. You can undo with Cmd+Z.',
      confirmLabel: 'Load Sample',
      cancelLabel: 'Keep Editing',
      variant: 'warning',
      onConfirm: () => {
        loadSampleCatalog(true);
      },
    });
  };

  const handleClearAll = () => {
    setConfirmDialog({
      isOpen: true,
      title: 'Clear All Translation Keys',
      description: 'Are you sure you want to clear all translation keys? All rows in the spreadsheet will be removed. You can undo this action with Cmd+Z.',
      confirmLabel: 'Clear All Keys',
      cancelLabel: 'Keep Editing',
      variant: 'destructive',
      onConfirm: () => {
        setItems([]);
      },
    });
  };

  const handleOpenAiTranslate = (targetLang?: string, targetKey?: string, targetKeys?: string[]) => {
    setAiTargetLang(targetLang);
    setAiTargetKey(targetKey);
    setAiTargetKeys(targetKeys);
    setIsAiTranslateOpen(true);
  };

  // Clear every search / namespace / status / missing-column filter at once
  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedNamespace('all');
    setActiveFilter('all');
    setStatusFilter('all');
    setFilterMissingLang(null);
  };

  const handleGeneratePseudoLocale = useCallback(() => {
    const sourceLang = languages.includes('en') ? 'en' : languages[0];
    const pseudoRecords = generatePseudoLocaleRecords(items, sourceLang);
    const pseudoCode = 'qps-ploc';
    if (!languages.includes(pseudoCode)) {
      setLanguages(prev => [...prev, pseudoCode]);
    }
    const updated = items.map(item => ({
      ...item,
      [pseudoCode]: pseudoRecords[item.key] || '',
    }));
    setItems(updated);
  }, [languages, items, setItems, setLanguages]);

  // Quick stats summary
  const totalKeys = items.length;
  const totalMissing = useMemo(() => {
    const sourceLang = languages.includes('en') ? 'en' : languages[0];
    return items.filter(item => {
      const sourceText = item[sourceLang];
      return languages.some(l => isEffectivelyMissing(item[l], sourceText));
    }).length;
  }, [items, languages]);

  // Command palette command definitions
  const paletteCommands: CommandItem[] = useMemo(
    () => [
      {
        id: 'folder-sync',
        category: 'Export',
        title: 'Local Folder Direct Sync',
        description: 'Read and write translation files directly to local disk without ZIPs',
        icon: <FolderSync className="size-3.5" />,
        action: () => setIsFolderSyncOpen(true),
      },
      {
        id: 'translation-memory',
        category: 'AI',
        title: 'Translation Memory (TM Cache)',
        description: 'Search and reuse previously approved translations across keys',
        icon: <Brain className="size-3.5" />,
        action: () => setIsTranslationMemoryOpen(true),
      },
      {
        id: 'duplicate-finder',
        category: 'Spreadsheet',
        title: 'Duplicate Value Finder',
        description: 'Find and audit redundant translation values across keys',
        icon: <Copy className="size-3.5" />,
        action: () => setIsDuplicateFinderOpen(true),
      },
      {
        id: 'icu-tester',
        category: 'Spreadsheet',
        title: 'ICU Plural & Variable Tester',
        description: 'Interactive test suite for ICU plural messages and parameter interpolation',
        icon: <Sliders className="size-3.5" />,
        action: () => setIsIcuTesterOpen(true),
      },
      {
        id: 'find-replace',
        category: 'Spreadsheet',
        title: 'Find & Replace Across Languages',
        description: 'Search and replace across keys, translations, and context with Regex',
        shortcut: 'Cmd+F',
        icon: <Replace className="size-3.5" />,
        action: () => setIsFindReplaceOpen(true),
      },
      {
        id: 'linter',
        category: 'Spreadsheet',
        title: 'Localization QA & Consistency Linter',
        description: 'Scan and auto-fix whitespace, variable mismatches, duplicates, and expansion',
        shortcut: 'Lint',
        icon: <Sparkles className="size-3.5" />,
        action: () => setIsLinterOpen(true),
      },
      {
        id: 'scorecard',
        category: 'View',
        title: 'Localization Health & Completion Scorecard',
        description: 'Track progress %, missing translations, and variable integrity',
        icon: <Activity className="size-3.5" />,
        action: () => setIsScorecardOpen(true),
      },
      {
        id: 'glossary',
        category: 'AI',
        title: 'AI Translation Glossary & Termbase',
        description: 'Manage brand name and term translation rules',
        icon: <BookOpen className="size-3.5" />,
        action: () => setIsGlossaryOpen(true),
      },
      {
        id: 'pseudoloc',
        category: 'Spreadsheet',
        title: 'Generate Pseudolocale (qps-ploc)',
        description: 'Accent expansion test column for UI layout stress-testing',
        icon: <FlaskConical className="size-3.5" />,
        action: () => handleGeneratePseudoLocale(),
      },
      {
        id: 'ai-translate',
        category: 'AI',
        title: 'Auto-Translate Missing Keys (OpenRouter)',
        description: 'Batch translate untranslated keys with variable protection',
        shortcut: 'AI',
        icon: <Sparkles className="size-3.5" />,
        action: () => handleOpenAiTranslate(),
      },
      {
        id: 'add-key',
        category: 'Spreadsheet',
        title: 'Add New Translation Key',
        description: 'Create a new translation entry with namespace',
        shortcut: '↵',
        icon: <Plus className="size-3.5" />,
        action: () => setIsAddKeyOpen(true),
      },
      {
        id: 'add-language',
        category: 'Spreadsheet',
        title: 'Add Language Column',
        description: 'Add a new target language column (e.g. ja, zh, th, fr)',
        icon: <Globe className="size-3.5" />,
        action: () => setIsAddLanguageOpen(true),
      },
      {
        id: 'filter-missing',
        category: 'View',
        title: 'Filter: Show Only Missing Keys',
        description: 'Focus only on keys needing translations',
        icon: <AlertCircle className="size-3.5" />,
        action: () => setActiveFilter('missing'),
      },
      {
        id: 'filter-all',
        category: 'View',
        title: 'Filter: Show All Translations',
        description: 'Clear missing filter',
        icon: <CheckCircle2 className="size-3.5" />,
        action: () => setActiveFilter('all'),
      },
      {
        id: 'undo',
        category: 'History',
        title: 'Undo Last Action',
        shortcut: 'Ctrl+Z',
        icon: <Undo2 className="size-3.5" />,
        action: () => undo(),
      },
      {
        id: 'redo',
        category: 'History',
        title: 'Redo Last Action',
        shortcut: 'Ctrl+Y',
        icon: <Redo2 className="size-3.5" />,
        action: () => redo(),
      },
      {
        id: 'save-project',
        category: 'Export',
        title: 'Save Project (.jsonlink)',
        description: 'Save complete spreadsheet file for later restoration',
        shortcut: 'Ctrl+S',
        icon: <Save className="size-3.5" />,
        action: () => setIsSaveProjectOpen(true),
      },
      {
        id: 'export-dialog',
        category: 'Export',
        title: 'Export Translations (Excel, CSV, JSON, Flutter ARB, XLIFF, PO, YAML, Android, iOS, TypeScript)',
        description: 'Choose export format and download',
        icon: <FileSpreadsheet className="size-3.5" />,
        action: () => setIsExportOpen(true),
      },
      {
        id: 'recent-projects',
        category: 'History',
        title: 'Recent Projects & History',
        description: 'Browse and restore past localization projects from IndexedDB',
        icon: <Clock className="size-3.5" />,
        action: () => setIsRecentProjectsOpen(true),
      },
      {
        id: 'keyboard-shortcuts',
        category: 'Help',
        title: 'Keyboard Shortcuts Cheat Sheet',
        description: 'View all keyboard shortcuts and navigation hotkeys',
        shortcut: '?',
        icon: <Keyboard className="size-3.5" />,
        action: () => setIsShortcutsOpen(true),
      },
      {
        id: 'user-guide',
        category: 'Help',
        title: 'User Guide & Documentation',
        description: 'Comprehensive guides, formats, shortcuts, and spreadsheet features',
        shortcut: 'Docs',
        icon: <BookOpen className="size-3.5" />,
        action: openDocs,
      },
      {
        id: 'changelog',
        category: 'Help',
        title: 'Changelog & Release Notes',
        description: 'View version history, new features, and security updates',
        icon: <Clock className="size-3.5" />,
        action: openChangelog,
      },
      ...(!isDevMode
        ? [
            {
              id: 'about',
              category: 'Help' as const,
              title: 'About JSON Link',
              description: 'Learn about the project, privacy, and tech stack',
              icon: <Info className="size-3.5" />,
              action: openAbout,
            },
          ]
        : []),
      {
        id: 'toggle-theme',
        category: 'View',
        title: isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        icon: isDark ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />,
        action: toggleTheme,
      },
    ],
    [isDark, undo, redo, isDevMode, handleGeneratePseudoLocale]
  );

  // Dedicated About page route (/about) - only on regular web, not in devtool
  if (!isDevMode && route === 'about') {
    return (
      <Suspense fallback={<PageLoadingFallback isDark={isDark} />}>
        <AboutPage
          onBack={closeAbout}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onOpenDocs={openDocs}
          onOpenChangelog={openChangelog}
          onOpenLegal={openLegal}
        />
      </Suspense>
    );
  }

  // Dedicated Changelog page route (/changelog)
  if (route === 'changelog') {
    return (
      <Suspense fallback={<PageLoadingFallback isDark={isDark} />}>
        <ChangelogPage
          onBack={closeChangelog}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onOpenDocs={openDocs}
          onOpenAbout={!isDevMode ? openAbout : undefined}
          onOpenLegal={openLegal}
        />
      </Suspense>
    );
  }

  // Dedicated Documentation page route (/docs)
  if (route === 'docs') {
    return (
      <Suspense fallback={<PageLoadingFallback isDark={isDark} />}>
        <DocsPage onBack={closeDocs} isDark={isDark} onToggleTheme={toggleTheme} />
      </Suspense>
    );
  }

  // Dedicated Legal pages route (/privacy, /terms, /cookies)
  if (route === 'privacy' || route === 'terms' || route === 'cookies') {
    return (
      <Suspense fallback={<PageLoadingFallback isDark={isDark} />}>
        <LegalPage
          initialTab={route}
          onBack={closeLegal}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onNavigateTab={(tab) => openLegal(tab)}
        />
      </Suspense>
    );
  }

  // 404 Not Found for any unrecognised URL path
  if (route === 'not-found') {
    return (
      <Suspense fallback={<PageLoadingFallback isDark={isDark} />}>
        <NotFoundPage
          onBack={closeNotFound}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onOpenDocs={openDocs}
          onOpenAbout={!isDevMode ? openAbout : undefined}
          docsHref={`${getDevBase()}/docs`}
          aboutHref={`${getDevBase()}/about`}
        />
      </Suspense>
    );
  }

  return (
    <div className={`h-screen w-full max-w-full flex flex-col overflow-hidden bg-background text-foreground ${isDark ? 'dark' : ''}`}>
      {/* Top MS Excel Ribbon Header: Edge-to-edge */}
      <header className="border-b border-border bg-card px-3 sm:px-4 h-12 flex items-center justify-between shrink-0 select-none w-full max-w-full">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <button
            onClick={handleLogoClick}
            className="flex items-center gap-2 cursor-pointer hover:opacity-85 transition-opacity text-left outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md shrink-0"
            title={(!isDevMode && (items.length > 0 || isWorkspaceActive)) ? "Return to Landing (with Save prompt)" : "JSON Link"}
          >
            <Logo size="md" showText={false} className="sm:hidden" />
            <Logo size="md" showText={true} className="hidden sm:flex" />
          </button>

          {/* Back to Home button: Only on regular web, NOT in devtool */}
          {!isDevMode && (items.length > 0 || isWorkspaceActive) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogoClick}
              className="gap-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer h-7 px-1.5 sm:px-2 shrink-0"
              title="Close current project and return to landing page"
            >
              <ArrowLeft className="size-3.5" />
              <span className="hidden sm:inline font-medium">Home</span>
            </Button>
          )}

          {isDevMode && (
            <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 text-xs font-mono font-bold select-none shrink-0">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Dev HMR</span>
            </div>
          )}

          {/* Editable Project Name or Subtitle */}
          {(items.length > 0 || isWorkspaceActive) ? (
            <div className="flex items-center gap-1 min-w-0 pl-1.5 sm:pl-2.5 border-l border-border">
              {isEditingProjectName ? (
                <input
                  ref={projectNameInputRef}
                  type="text"
                  value={projectName}
                  onChange={e => setProjectName(e.target.value)}
                  onBlur={() => setIsEditingProjectName(false)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === 'Escape') {
                      setIsEditingProjectName(false);
                    }
                  }}
                  className="h-6 px-1.5 sm:px-2 text-xs font-semibold bg-background border border-primary rounded outline-none focus-visible:ring-2 focus-visible:ring-ring w-20 sm:w-36 md:w-44 text-foreground shadow-sm shrink-0"
                />
              ) : (
                <button
                  onClick={() => {
                    setIsEditingProjectName(true);
                    setTimeout(() => projectNameInputRef.current?.focus(), 0);
                  }}
                  className="group flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-muted/80 text-xs font-semibold text-foreground transition-colors cursor-pointer min-w-0"
                  title="Click to rename project"
                >
                  <span className="truncate max-w-[70px] sm:max-w-[150px] md:max-w-[200px]">{projectName}</span>
                  <Pencil className="size-3 text-muted-foreground opacity-40 group-hover:opacity-100 transition-opacity shrink-0" />
                </button>
              )}
              {githubSyncConfig?.repo && (
                <button
                  type="button"
                  onClick={() => setIsGitHubSyncOpen(true)}
                  className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-muted/70 hover:bg-muted border border-border text-[11px] font-mono text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0 max-w-[220px]"
                  title={`Linked GitHub repo: ${githubSyncConfig.repo}${githubSyncConfig.branch ? ` (${githubSyncConfig.branch})` : ''} — Click to open GitHub Sync`}
                >
                  <GithubIcon className="size-3 shrink-0" />
                  <span className="truncate">{githubSyncConfig.repo}</span>
                  {githubSyncConfig.branch && (
                    <span className="text-primary/80 shrink-0">• {githubSyncConfig.branch}</span>
                  )}
                </button>
              )}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground hidden lg:inline">
              — Private In-Browser Translation Workspace
            </span>
          )}

          {/* Header Stats Badges — xl+ only to guarantee breathing room for QA Suite and controls */}
          {totalKeys > 0 && (
            <div className="hidden xl:flex items-center gap-2 ml-2 pl-2.5 border-l border-border text-xs text-muted-foreground min-w-0">
              <span className="flex items-center gap-1 font-medium text-foreground whitespace-nowrap shrink-0">
                <Key className="size-3 text-primary shrink-0" /> {totalKeys.toLocaleString()} keys
              </span>
              <span className="shrink-0">•</span>
              <button
                onClick={() => setIsAddLanguageOpen(true)}
                className="flex items-center gap-1 min-w-0 hover:text-foreground hover:bg-muted/70 px-1.5 py-0.5 rounded cursor-pointer transition-colors"
                title={`Languages: ${languages.join(', ')} — click to add or manage`}
              >
                <Globe className="size-3 text-emerald-600 shrink-0" />
                <span className="whitespace-nowrap truncate max-w-[120px] xl:max-w-[200px]">
                  {languages.slice(0, 3).map(l => l.toUpperCase()).join(', ')}
                  {languages.length > 3 ? ` +${languages.length - 3}` : ''}
                </span>
                <Plus className="size-2.5 ml-0.5 text-muted-foreground shrink-0" />
              </button>
              {totalMissing > 0 ? (
                <>
                  <span>•</span>
                  <button
                    onClick={() => setActiveFilter(activeFilter === 'missing' ? 'all' : 'missing')}
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded cursor-pointer font-medium transition-colors ${activeFilter === 'missing'
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/30'
                      : 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10'
                      }`}
                    title={activeFilter === 'missing' ? 'Showing missing keys only. Click to show all.' : 'Click to filter missing translations'}
                  >
                    <AlertCircle className="size-3 shrink-0" />
                    <span>{totalMissing} missing</span>
                    {activeFilter === 'missing' && <span className="text-xs bg-amber-500/20 px-1 rounded">Filtered</span>}
                  </button>
                </>
              ) : (
                <>
                  <span>•</span>
                  <span className="flex items-center gap-1 text-emerald-600 font-medium">
                    <CheckCircle2 className="size-3 shrink-0" /> 100% translated
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        <nav aria-label="Header Actions" className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {(items.length > 0 || isWorkspaceActive) && (
            <div className="flex items-center border-r border-border pr-1 sm:pr-1.5 mr-0.5">
              <CollabHeaderControl
                isCollabConnected={Boolean(collabSession)}
                collabPeerCount={collabPeers.length + 1}
                onOpenCollab={() => setIsCollabModalOpen(true)}
                localPeerProfile={localPeerProfile}
                collabPeers={collabPeers}
                followingPeerName={followingPeerName}
                onFollowPeer={setFollowingPeerName}
                onJumpToPeerCell={handleJumpToPeerCell}
              />
            </div>
          )}

          {/* Install App: Only shown on landing page, hidden in spreadsheet view */}
          {items.length === 0 && !isWorkspaceActive && (
            <div className="hidden md:block">
              <PwaInstallButton />
            </div>
          )}

          {items.length === 0 && !isWorkspaceActive && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-7 px-2 sm:px-2.5 text-xs gap-1.5 cursor-pointer border-border hover:bg-accent/80 hover:border-primary/40 text-foreground transition-all shadow-2xs shrink-0"
            >
              <a
                href={`${getDevBase()}/docs`}
                onClick={(e) => onSameTabLinkClick(e, openDocs)}
                title="User Guide & Documentation"
              >
                <BookOpen className="size-3.5" />
                <span className="hidden md:inline font-medium">Docs</span>
              </a>
            </Button>
          )}

          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-7 px-1.5 sm:px-2 text-xs gap-1 cursor-pointer text-muted-foreground hover:text-foreground hover:bg-muted/60 shrink-0"
          >
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="Star JSON Link on GitHub"
              aria-label="Star JSON Link on GitHub"
            >
              <GithubIcon className="size-3.5 shrink-0" />
              <span className="hidden sm:inline font-medium text-xs">Star</span>
              <Star className="size-3 text-muted-foreground shrink-0" />
            </a>
          </Button>

          {/* Recent Projects History button */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsRecentProjectsOpen(true)}
            className="h-7 px-1.5 sm:px-2 text-xs gap-1 cursor-pointer text-muted-foreground hover:text-foreground hover:bg-muted/60 shrink-0"
            title="Recent Projects History"
          >
            <Clock className="size-3.5" />
            <span className="hidden xl:inline font-medium">Recent</span>
          </Button>

          {/* Keyboard Shortcuts button */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsShortcutsOpen(true)}
            className="h-7 px-1.5 sm:px-2 text-xs gap-1 cursor-pointer text-muted-foreground hover:text-foreground hover:bg-muted/60 shrink-0"
            title="Keyboard Shortcuts (?)"
          >
            <Keyboard className="size-3.5" />
            <span className="hidden xl:inline font-medium">Shortcuts</span>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            className="size-7 rounded cursor-pointer"
            title={isDark ? 'Light Mode' : 'Dark Mode'}
          >
            {isDark ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
          </Button>
        </nav>
      </header>

      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {isSyncing
          ? 'Syncing folder to disk.'
          : lastSyncedAt
            ? `Folder last synced at ${lastSyncedAt.toLocaleTimeString()}.`
            : ''}
      </div>

      {/* Main Content Area */}
      {!isDevMode && !isWorkspaceActive && items.length === 0 ? (
        <Suspense fallback={null}>
          <LandingPage
            onStartEmptySheet={handleStartEmptySheet}
            onResetToSample={() => {
              if (isStartingEmptyRef.current || isExitingRef.current || Date.now() < exitCooldownUntilRef.current) return;
              handleResetToSample();
            }}
            onDirectFiles={handleDirectFiles}
            onOpenAbout={openAbout}
            onOpenDocs={openDocs}
            onOpenChangelog={openChangelog}
            onOpenLegal={openLegal}
            isDark={isDark}
            onToggleTheme={toggleTheme}
          />
        </Suspense>
      ) : (
        // Full-bleed MS Excel View: Zero outer padding, edge-to-edge spreadsheet!
        <div className="flex-1 flex flex-col w-full h-full min-h-0 overflow-hidden">
          {/* Ribbon Toolbar: Flush edge-to-edge */}
          <Toolbar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedNamespace={selectedNamespace}
            onNamespaceChange={setSelectedNamespace}
            namespaces={namespaces}
            activeFilter={activeFilter}
            onFilterChange={(f) => {
              setActiveFilter(f);
              if (f === 'all') {
                setFilterMissingLang(null);
              }
            }}
            filterMissingLang={filterMissingLang}
            onClearFilterMissingLang={() => setFilterMissingLang(null)}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            onOpenAddKey={() => setIsAddKeyOpen(true)}
            onOpenAddLanguage={() => setIsAddLanguageOpen(true)}
            onOpenImport={() => setIsImportOpen(true)}
            onOpenExport={() => setIsExportOpen(true)}
            onOpenSaveProject={() => setIsSaveProjectOpen(true)}
            onOpenShare={() => setIsShareModalOpen(true)}
            onOpenCollab={() => setIsCollabModalOpen(true)}
            isCollabConnected={Boolean(collabSession)}
            collabPeerCount={collabPeers.length + 1}
            onResetToSample={handleResetToSampleFromStudio}
            onClearAll={handleClearAll}
            hasItems={items.length > 0}
            onUndo={undo}
            onRedo={redo}
            canUndo={canUndo}
            canRedo={canRedo}
            onOpenAiTranslate={() => handleOpenAiTranslate()}
            onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
            onOpenFindReplace={() => setIsFindReplaceOpen(true)}
            onOpenScorecard={() => setIsScorecardOpen(true)}
            onOpenLinter={() => setIsLinterOpen(true)}
            lintIssueCount={lintIssueCount}
            onOpenGlossary={() => setIsGlossaryOpen(true)}
            linkedFolderName={linkedFolderName}
            onOpenFolderSync={() => setIsFolderSyncOpen(true)}
            onOpenGitHubSync={() => setIsGitHubSyncOpen(true)}
            onOpenTranslationMemory={() => setIsTranslationMemoryOpen(true)}
            onOpenDuplicateFinder={() => setIsDuplicateFinderOpen(true)}
            onOpenIcuTester={() => setIsIcuTesterOpen(true)}
            isDevMode={isDevMode}
            onSaveToDevDisk={handleSaveToDevDisk}
            isDevDiskDirty={isDevDiskDirty}
            isSavingToDevDisk={isSavingToDevDisk}
          />

          {/* First-Open Coaching Tip (one-time dismissible banner) */}
          {!isCoachingDismissed && items.length > 0 && (
            <div className="shrink-0 bg-primary/5 dark:bg-primary/10 border-b border-primary/20 px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 text-xs text-foreground transition-all">
              <div className="flex items-center gap-2 min-w-0">
                <span className="size-5 rounded bg-primary/15 text-primary flex items-center justify-center shrink-0">
                  <Lightbulb className="size-3 text-primary" />
                </span>
                <p className="text-[11px] sm:text-xs text-muted-foreground truncate sm:text-clip">
                  <strong className="text-foreground font-semibold">Private & In-Browser:</strong> Your spreadsheet changes are saved automatically in this browser. Use <span className="font-semibold text-primary">Share</span> or <span className="font-semibold text-emerald-600 dark:text-emerald-400">Save (.jsonlink)</span> to back up or hand off anytime.
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleDismissCoaching}
                  className="text-[11px] font-medium text-primary hover:underline px-1.5 py-0.5 rounded cursor-pointer"
                >
                  Got it
                </button>
                <button
                  type="button"
                  onClick={handleDismissCoaching}
                  className="p-1 text-muted-foreground hover:text-foreground rounded cursor-pointer hover:bg-primary/10 transition-colors"
                  aria-label="Dismiss first-open tip"
                  title="Dismiss tip"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Full-bleed Edge-to-Edge Spreadsheet Table */}
          <SpreadsheetTable
            items={filteredItems}
            allItems={items}
            languages={languages}
            onUpdateCell={handleUpdateCell}
            onUpdateKey={handleUpdateKey}
            onUpdateMaxLength={handleUpdateMaxLength}
            onUpdateContextUrl={handleUpdateContextUrl}
            onDeleteRow={handleDeleteRow}
            onDuplicateRow={handleDuplicateRow}
            onDeleteLanguage={handleDeleteLanguage}
            onRenameLanguage={handleRenameLanguage}
            onAddRow={() => setIsAddKeyOpen(true)}
            onOpenImport={() => setIsImportOpen(true)}
            onBatchUpdate={handleBatchUpdate}
            onOpenAiTranslate={handleOpenAiTranslate}
            onUpdateRowStatus={handleUpdateRowStatus}
            onBulkUpdateStatus={handleBulkUpdateStatus}
            onBulkDeleteRows={handleBulkDeleteRows}
            filterMissingLang={filterMissingLang}
            activeFilter={activeFilter}
            searchQuery={searchQuery}
            totalItemCount={items.length}
            onClearFilters={handleClearFilters}
            collabPeers={collabPeers}
            onActiveCellChange={handleActiveCellChange}
            onPointerMove={collabSession ? handlePointerMove : undefined}
            onPointerLeave={collabSession ? handlePointerLeave : undefined}
            onScrollPositionChange={handleCollabScroll}
            followingPeerName={followingPeerName}
            onStopFollowing={() => setFollowingPeerName(null)}
            onToggleFilterMissingLang={(lang) => {
              setFilterMissingLang(prev => (prev === lang ? null : lang));
            }}
            onOpenAddLanguage={() => setIsAddLanguageOpen(true)}
            ignoreExtraVariables={ignoreExtraVariables}
          />

            {/* Primary actions always within reach on narrow viewports
                (complements the ⋯ overflow menu; hidden ≥ sm) */}
            {(items.length > 0 || isWorkspaceActive) && (
              <div className="sm:hidden shrink-0 grid grid-cols-3 gap-px bg-border border-t border-border">
                <button
                  onClick={() => setIsImportOpen(true)}
                  className="flex items-center justify-center gap-1.5 h-11 bg-card text-xs font-medium text-foreground active:bg-muted cursor-pointer"
                >
                  <Upload className="size-3.5" /> Import
                </button>
                <button
                  onClick={() => setIsExportOpen(true)}
                  className="flex items-center justify-center gap-1.5 h-11 bg-primary text-xs font-semibold text-primary-foreground active:bg-primary/90 cursor-pointer"
                >
                  <Download className="size-3.5" /> Export
                </button>
                <button
                  onClick={() => setIsSaveProjectOpen(true)}
                  className="flex items-center justify-center gap-1.5 h-11 bg-primary text-xs font-semibold text-primary-foreground active:bg-primary/90 cursor-pointer"
                >
                  <Save className="size-3.5" /> Save
                </button>
              </div>
            )}
        </div>
      )}

      {/* Modals & Dialogs */}
      <AddKeyDialog
        open={isAddKeyOpen}
        onOpenChange={setIsAddKeyOpen}
        languages={languages}
        onAddKey={handleAddKey}
        existingKeys={isAddKeyOpen ? items.map(i => i.key) : []}
      />

      <AddLanguageDialog
        open={isAddLanguageOpen}
        onOpenChange={setIsAddLanguageOpen}
        existingLanguages={languages}
        onAddLanguage={handleAddLanguage}
      />

      <Suspense fallback={null}>
        {isImportOpen && (
          <ImportModal
            open={isImportOpen}
            onOpenChange={setIsImportOpen}
            currentItems={items}
            currentLanguages={languages}
            onImportComplete={handleImportComplete}
          />
        )}

        {isExportOpen && (
          <ExportModal
            open={isExportOpen}
            onOpenChange={setIsExportOpen}
            items={items}
            languages={languages}
            defaultFilename={projectName}
          />
        )}

        {isExitConfirmOpen && (
          <ExitConfirmDialog
            open={isExitConfirmOpen}
            onOpenChange={setIsExitConfirmOpen}
            items={items}
            languages={languages}
            onConfirmExit={handleConfirmExit}
            defaultProjectName={projectName}
            githubSyncConfig={githubSyncConfig}
          />
        )}

        {isSaveProjectOpen && (
          <SaveProjectModal
            open={isSaveProjectOpen}
            onOpenChange={setIsSaveProjectOpen}
            items={items}
            languages={languages}
            defaultProjectName={projectName}
            githubSyncConfig={githubSyncConfig}
          />
        )}

        {isShareModalOpen && (
          <ShareModal
            open={isShareModalOpen}
            onOpenChange={setIsShareModalOpen}
            items={items}
            languages={languages}
            projectName={projectName}
            githubSyncConfig={githubSyncConfig}
          />
        )}

        {isUnlockDialogOpen && (
          <UnlockShareDialog
            open={isUnlockDialogOpen}
            onOpenChange={setIsUnlockDialogOpen}
            shareHash={pendingShareHash || ''}
            encryptedFileContent={pendingEncryptedFile?.content}
            onUnlocked={handleShareUnlocked}
            onCancel={() => {
              setPendingShareHash(null);
              setPendingEncryptedFile(null);
              if (typeof window !== 'undefined' && window.location.hash) {
                window.history.replaceState(null, '', window.location.pathname);
              }
            }}
          />
        )}

        {Boolean(pendingCollabRoomId) && (
          <CollabPinDialog
            open={Boolean(pendingCollabRoomId)}
            onOpenChange={open => {
              if (!open) cancelCollabPin();
            }}
            roomId={pendingCollabRoomId || ''}
            onJoin={joinCollabWithPin}
            onCancel={cancelCollabPin}
            errorMessage={collabAuthError}
            onClearError={clearCollabAuthError}
            isConnecting={isCollabConnecting}
          />
        )}

        {/* AI Auto-Translation Modal */}
        {isAiTranslateOpen && (
          <AiTranslateModal
            isOpen={isAiTranslateOpen}
            onClose={() => {
              setIsAiTranslateOpen(false);
              setAiTargetLang(undefined);
              setAiTargetKey(undefined);
              setAiTargetKeys(undefined);
            }}
            items={items}
            languages={languages}
            onApplyTranslations={setItems}
            preselectedTargetLang={aiTargetLang}
            targetKey={aiTargetKey}
            targetKeys={aiTargetKeys}
          />
        )}

        {/* Command Palette (Ctrl+K / Cmd+K) */}
        {isCommandPaletteOpen && (
          <CommandPalette
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
            commands={paletteCommands}
          />
        )}

        {/* Diff & Merge Modal on Import */}
        {isDiffMergeOpen && (
          <DiffMergeModal
            isOpen={isDiffMergeOpen}
            onClose={() => {
              setIsDiffMergeOpen(false);
              setPendingDiff(null);
            }}
            diff={pendingDiff}
            onConfirmMerge={handleConfirmMerge}
          />
        )}

        {/* Reusable Custom Modal Confirmation / Alert Dialog */}
        {Boolean(confirmDialog) && (
          <ConfirmDialog
            config={confirmDialog}
            onClose={() => setConfirmDialog(null)}
          />
        )}

        {/* Find & Replace Across Languages (Cmd+F / Cmd+H) */}
        {isFindReplaceOpen && (
          <FindReplaceModal
            isOpen={isFindReplaceOpen}
            onClose={() => setIsFindReplaceOpen(false)}
            items={items}
            languages={languages}
            initialTab={findReplaceInitialTab}
            onApplyReplace={(updatedItems) => {
              setItems(updatedItems);
            }}
            onJumpToKey={(key) => {
              setSearchQuery(key);
            }}
            onFilterTable={(query) => {
              setSearchQuery(query);
            }}
          />
        )}

        {/* Localization Health & Completion Scorecard */}
        {isScorecardOpen && (
          <ScorecardModal
            isOpen={isScorecardOpen}
            onClose={() => setIsScorecardOpen(false)}
            items={items}
            languages={languages}
            sourceLanguage={languages.includes('en') ? 'en' : languages[0]}
            onTranslateMissing={(targetLang) => {
              handleOpenAiTranslate(targetLang);
            }}
            ignoreExtraVariables={ignoreExtraVariables}
            onToggleIgnoreExtraVariables={handleToggleIgnoreExtraVariables}
          />
        )}

        {/* Standalone AI Translation Glossary & Termbase */}
        {isGlossaryOpen && (
          <GlossaryModal
            isOpen={isGlossaryOpen}
            onClose={() => setIsGlossaryOpen(false)}
          />
        )}

        {/* Localization QA & Consistency Linter */}
        {isLinterOpen && (
          <LinterModal
            isOpen={isLinterOpen}
            onClose={() => setIsLinterOpen(false)}
            items={items}
            languages={languages}
            onApplyItems={setItems}
            onJumpToCell={(key) => {
              setSearchQuery(key);
            }}
            ignoreExtraVariables={ignoreExtraVariables}
            onToggleIgnoreExtraVariables={handleToggleIgnoreExtraVariables}
          />
        )}

        {/* Local Folder Direct Sync Modal */}
        {isFolderSyncOpen && (
          <FolderSyncModal
            isOpen={isFolderSyncOpen}
            onClose={() => setIsFolderSyncOpen(false)}
            folderName={linkedFolderName}
            fileCount={languages.length}
            lastSyncedAt={lastSyncedAt}
            autoSync={autoSync}
            onToggleAutoSync={handleToggleAutoSync}
            onSelectFolder={handleSelectFolder}
            onSyncToDisk={handleSyncToDisk}
            onReloadFromDisk={handleReloadFromDisk}
            onDisconnectFolder={handleDisconnectFolder}
            isSyncing={isSyncing}
          />
        )}

        {/* GitHub Localization Sync & Pull Request Modal */}
        {isGitHubSyncOpen && (
          <GitHubSyncModal
            isOpen={isGitHubSyncOpen}
            onClose={() => setIsGitHubSyncOpen(false)}
            items={items}
            languages={languages}
            onImportTranslations={handleImportComplete}
            projectName={projectName}
            projectGitHubConfig={githubSyncConfig}
            onSaveProjectGitHubConfig={setGithubSyncConfig}
          />
        )}

        {/* Translation Memory (TM Cache) Modal */}
        {isTranslationMemoryOpen && (
          <TranslationMemoryModal
            isOpen={isTranslationMemoryOpen}
            onClose={() => setIsTranslationMemoryOpen(false)}
            items={items}
            languages={languages}
            onApplyAutoFill={handleBatchUpdate}
          />
        )}

        {/* Duplicate Value Finder Modal */}
        {isDuplicateFinderOpen && (
          <DuplicateFinderModal
            isOpen={isDuplicateFinderOpen}
            onClose={() => setIsDuplicateFinderOpen(false)}
            items={items}
            languages={languages}
            onSelectKey={(key) => {
              setSearchQuery(key);
            }}
          />
        )}

        {/* ICU Plural & Variable Tester Modal */}
        {isIcuTesterOpen && (
          <IcuTesterModal
            isOpen={isIcuTesterOpen}
            onClose={() => setIsIcuTesterOpen(false)}
            items={items}
            languages={languages}
          />
        )}

        {/* Real-time WebRTC Collaboration Modal */}
        {isCollabModalOpen && (
          <LiveCollabModal
            isOpen={isCollabModalOpen}
            onClose={() => setIsCollabModalOpen(false)}
            isConnected={Boolean(collabSession)}
            currentRoomId={collabSession?.roomId || null}
            currentRoomPassword={collabPassword}
            peers={collabPeers}
            localUser={localPeerProfile}
            onStartSession={(roomId, password, userName) =>
              handleStartCollabSession(roomId, password, userName, true)
            }
            onEndSession={handleEndCollabSession}
          />
        )}

        {/* Recent Projects & History Modal */}
        {isRecentProjectsOpen && (
          <RecentProjectsModal
            isOpen={isRecentProjectsOpen}
            onClose={() => setIsRecentProjectsOpen(false)}
            onOpenProject={(proj) => {
              setItemsWithoutHistory(proj.items || []);
              setLanguages(proj.languages && proj.languages.length > 0 ? proj.languages : ['en']);
              setProjectName(proj.name || 'translations');
              setGithubSyncConfig(proj.githubSync);
            }}
          />
        )}

        {/* Keyboard Shortcuts Cheat Sheet Modal */}
        {isShortcutsOpen && (
          <ShortcutsModal
            isOpen={isShortcutsOpen}
            onClose={() => setIsShortcutsOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
}

export default App;
