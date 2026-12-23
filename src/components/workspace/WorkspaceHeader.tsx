import type { Dispatch, RefObject, SetStateAction } from 'react';
import { TranslationItem } from '@/types';
import type { CollabPeerUser } from '@/lib/collabMeta';
import type { CollabSession } from '@/lib/collaboration';
import type { GitHubProjectConfig } from '@/types';
import { getDevBase } from '@/lib/devMode';

import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft,
  Pencil,
  Key,
  Globe,
  Plus,
  AlertCircle,
  CheckCircle2,
  BookOpen,
  Star,
  Clock,
  Keyboard,
  Sun,
  Moon,
} from 'lucide-react';
import { GithubIcon } from '@/components/GithubIcon';
import { CollabHeaderControl } from '@/components/CollabHeaderControl';
import { PwaInstallButton } from '@/components/PwaInstallButton';
import { onSameTabLinkClick } from '@/lib/sameTabLink';

const GITHUB_URL = 'https://github.com/pyaephyomaungdev/json-link';

export interface WorkspaceHeaderProps {
  activeFilter: "all" | "missing";
  collabPeers: CollabPeerUser[];
  collabSession: CollabSession | null;
  followingPeerName: string | null;
  githubSyncConfig: GitHubProjectConfig | undefined;
  handleJumpToPeerCell: (key: string, field: string) => void;
  handleLogoClick: () => void;
  isDark: boolean;
  isDevMode: boolean;
  isEditingProjectName: boolean;
  isWorkspaceActive: boolean;
  items: TranslationItem[];
  languages: string[];
  localPeerProfile: CollabPeerUser;
  openDocs: () => void;
  projectName: string;
  projectNameInputRef: RefObject<HTMLInputElement | null>;
  setActiveFilter: Dispatch<SetStateAction<"all" | "missing">>;
  setFollowingPeerName: Dispatch<SetStateAction<string | null>>;
  setIsAddLanguageOpen: Dispatch<SetStateAction<boolean>>;
  setIsCollabModalOpen: Dispatch<SetStateAction<boolean>>;
  setIsEditingProjectName: Dispatch<SetStateAction<boolean>>;
  setIsGitHubSyncOpen: Dispatch<SetStateAction<boolean>>;
  setIsRecentProjectsOpen: Dispatch<SetStateAction<boolean>>;
  setIsShortcutsOpen: Dispatch<SetStateAction<boolean>>;
  setProjectName: Dispatch<SetStateAction<string>>;
  toggleTheme: () => void;
  totalKeys: number;
  totalMissing: number;
}

/** Top MS Excel Ribbon Header: Edge-to-edge */
export function WorkspaceHeader({
  activeFilter,
  collabPeers,
  collabSession,
  followingPeerName,
  githubSyncConfig,
  handleJumpToPeerCell,
  handleLogoClick,
  isDark,
  isDevMode,
  isEditingProjectName,
  isWorkspaceActive,
  items,
  languages,
  localPeerProfile,
  openDocs,
  projectName,
  projectNameInputRef,
  setActiveFilter,
  setFollowingPeerName,
  setIsAddLanguageOpen,
  setIsCollabModalOpen,
  setIsEditingProjectName,
  setIsGitHubSyncOpen,
  setIsRecentProjectsOpen,
  setIsShortcutsOpen,
  setProjectName,
  toggleTheme,
  totalKeys,
  totalMissing,
}: WorkspaceHeaderProps) {
  return (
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
  );
}
