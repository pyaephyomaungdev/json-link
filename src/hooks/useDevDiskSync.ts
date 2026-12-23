import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { GitHubProjectConfig, TranslationItem } from '@/types';
import { loadLocalDraftAsync } from '@/lib/project';
import { getDevLocalesApi } from '@/lib/devMode';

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

interface UseDevDiskSyncOptions {
  isDevMode: boolean;
  items: TranslationItem[];
  languages: string[];
  setItemsWithoutHistory: (items: TranslationItem[]) => void;
  setLanguages: Dispatch<SetStateAction<string[]>>;
  setProjectName: Dispatch<SetStateAction<string>>;
  setGithubSyncConfig: Dispatch<SetStateAction<GitHubProjectConfig | undefined>>;
  setIsWorkspaceActive: Dispatch<SetStateAction<boolean>>;
}

/** Loads and saves locale files through the @jsonlink/vite-plugin dev server. */
export function useDevDiskSync({
  isDevMode,
  items,
  languages,
  setItemsWithoutHistory,
  setLanguages,
  setProjectName,
  setGithubSyncConfig,
  setIsWorkspaceActive,
}: UseDevDiskSyncOptions) {
  const [isDevDiskDirty, setIsDevDiskDirty] = useState(false);
  const [isSavingToDevDisk, setIsSavingToDevDisk] = useState(false);
  const [devDiskError, setDevDiskError] = useState<string | null>(null);
  const isInitialDevLoadRef = useRef(true);
  // Languages loaded from disk that the workspace also has. Dropping one of these is a deletion.
  const devDiskLanguagesRef = useRef<string[]>([]);

  // Dev mode: load disk locales, but keep a newer/different browser draft instead of clobbering it
  useEffect(() => {
    if (!isDevMode) return;
    setIsWorkspaceActive(true);

    const apiBase = getDevLocalesApi();
    let cancelled = false;

    Promise.all([
      loadLocalDraftAsync().catch(() => null),
      fetch(apiBase)
        .then(res => res.json())
        .catch(err => {
          console.error('Failed to load locales from Vite dev server:', err);
          if (!cancelled) setDevDiskError('Could not load locale files from the Vite dev server.');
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

      if (Array.isArray(data.invalidFiles) && data.invalidFiles.length > 0) {
        setDevDiskError(
          `Not loaded, invalid JSON: ${data.invalidFiles.join(', ')}. Fix the file and reload this page.`
        );
      }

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
          // A language that is on disk but not in an old draft was never deleted by the user.
          devDiskLanguagesRef.current = diskLanguages.filter(l => draft.languages.includes(l));
        } else if (diskLanguages.length > 0) {
          setLanguages(diskLanguages);
          devDiskLanguagesRef.current = diskLanguages;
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
        devDiskLanguagesRef.current = diskLanguages;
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
  }, [
    isDevMode,
    setItemsWithoutHistory,
    setLanguages,
    setProjectName,
    setGithubSyncConfig,
    setIsWorkspaceActive,
  ]);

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
      const apiBase = getDevLocalesApi();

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
        body: JSON.stringify({
          records,
          languages,
          removedLanguages: devDiskLanguagesRef.current.filter(l => !languages.includes(l)),
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setDevDiskError(`Save failed: ${data.error || 'unknown error'}`);
        return;
      }
      const skippedFiles: string[] = Array.isArray(data.skippedFiles) ? data.skippedFiles : [];
      devDiskLanguagesRef.current = languages;
      setIsDevDiskDirty(skippedFiles.length > 0);
      setDevDiskError(
        skippedFiles.length > 0
          ? `Not saved, invalid JSON on disk: ${skippedFiles.join(', ')}. Fix the file, then save again.`
          : null
      );
    } catch (err) {
      console.error('Error saving to dev disk:', err);
      setDevDiskError('Save failed: could not reach the Vite dev server.');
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

  const dismissDevDiskError = useCallback(() => setDevDiskError(null), []);

  return { isDevDiskDirty, isSavingToDevDisk, devDiskError, dismissDevDiskError, handleSaveToDevDisk };
}
