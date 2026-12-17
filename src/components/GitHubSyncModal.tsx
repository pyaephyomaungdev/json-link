import { useState, useEffect, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogBody,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import {
  GitPullRequest,
  GitBranch,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  Eye,
  EyeOff,
  Copy,
  Check,
  FileCode2,
  Download,
  Lightbulb,
  Lock,
  Globe,
  LogOut,
  Trash2,
  Bookmark,
} from 'lucide-react';
import { GithubIcon } from './GithubIcon';
import { encryptSecret, decryptSecret } from '@/lib/crypto';
import {
  SavedGitHubProjectLink,
  listSavedGitHubProjectLinks,
  getSavedGitHubProjectLink,
  saveGitHubProjectLink,
  deleteGitHubProjectLink,
} from '@/lib/project';
import { GitHubProjectConfig, GitHubSyncFormat, TranslationItem } from '@/types';
import {
  validateRepoString,
  fetchRepositoryInfo,
  fetchRepositoryBranches,
  discoverLocalesFiles,
  fetchLocalesFileContent,
  createPullRequestWithLocales,
  commitLocalesDirectly,
  generateTranslationBranchName,
  buildDefaultPrBody,
  isAllowedLocalesPath,
  fetchAuthenticatedUser,
  fetchUserRepositories,
  openGitHubOAuthPopup,
  GitHubLocalesFile,
  GitHubBranch,
  GitHubPrResult,
  GitHubUserProfile,
  GitHubUserRepo,
} from '@/lib/github';
import {
  parseJsonFile,
  parseAndroidXml,
  parseIosStrings,
  parseYamlFile,
  parseArbFile,
  parseXliffFile,
  parsePoFile,
  mergeTranslations,
  applyLanguageHint,
  translationItemsToLangMap,
} from '@/lib/parser';
import {
  generateLanguageJsonData,
  generateAndroidXml,
  generateIosStrings,
  generateArbData,
  generateXliff,
  generatePo,
  objectToYaml,
} from '@/lib/exporter';

interface GitHubSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: TranslationItem[];
  languages: string[];
  onImportTranslations: (items: TranslationItem[], languages: string[]) => void;
  projectName?: string;
  projectGitHubConfig?: GitHubProjectConfig;
  onSaveProjectGitHubConfig?: (config: GitHubProjectConfig | undefined) => void;
}

export function GitHubSyncModal({
  isOpen,
  onClose,
  items,
  languages,
  onImportTranslations,
  projectName,
  projectGitHubConfig,
  onSaveProjectGitHubConfig,
}: GitHubSyncModalProps) {
  const [activeTab, setActiveTab] = useState<'connect' | 'pull' | 'pr'>('connect');

  // Authentication & Repo state (persisted locally with AES-GCM encryption)
  const [token, setToken] = useState<string>('');
  const [showToken, setShowToken] = useState<boolean>(false);
  const [authMethod, setAuthMethod] = useState<'oauth' | 'pat' | null>(() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('jsonlink_github_auth_method') : null;
      return saved === 'oauth' || saved === 'pat' ? saved : null;
    } catch {
      return null;
    }
  });
  const [oauthScope, setOauthScope] = useState<'repo' | 'public_repo'>('repo');
  const [isOAuthLoading, setIsOAuthLoading] = useState<boolean>(false);
  const [oauthAvailable, setOauthAvailable] = useState<boolean | null>(null);
  const [connectedUser, setConnectedUser] = useState<GitHubUserProfile | null>(null);
  const [userRepos, setUserRepos] = useState<GitHubUserRepo[]>([]);
  const [isLoadingRepos, setIsLoadingRepos] = useState<boolean>(false);
  const [repoInput, setRepoInput] = useState<string>(() => {
    if (projectGitHubConfig?.repo) return projectGitHubConfig.repo;
    if (projectName) {
      const saved = getSavedGitHubProjectLink(projectName);
      if (saved?.repo) return saved.repo;
    }
    try {
      return (typeof localStorage !== 'undefined' ? localStorage.getItem('jsonlink_github_repo') : '') || '';
    } catch {
      return '';
    }
  });
  const [savedLinks, setSavedLinks] = useState<SavedGitHubProjectLink[]>(() => listSavedGitHubProjectLinks());
  const [repoDetails, setRepoDetails] = useState<{ defaultBranch: string; isPrivate: boolean } | null>(null);

  const loadAccountContext = async (activeToken: string, initialUser?: GitHubUserProfile) => {
    if (!activeToken.trim()) return;
    if (initialUser) {
      setConnectedUser(initialUser);
    }
    setIsLoadingRepos(true);
    try {
      const [profile, repos] = await Promise.all([
        initialUser ? Promise.resolve(initialUser) : fetchAuthenticatedUser(activeToken),
        fetchUserRepositories(activeToken),
      ]);
      setConnectedUser(profile);
      setUserRepos(repos);
    } catch {
      // Non-fatal: user can still type owner/repo manually
    } finally {
      setIsLoadingRepos(false);
    }
  };

  // Check if Cloudflare Pages GitHub OAuth endpoints are configured
  useEffect(() => {
    if (!isOpen || oauthAvailable !== null) return;
    let cancelled = false;
    fetch('/api/github/status')
      .then((res) => (res.ok ? res.json() : { configured: false }))
      .then((data) => {
        if (!cancelled) {
          setOauthAvailable(Boolean(data?.configured));
        }
      })
      .catch(() => {
        if (!cancelled) setOauthAvailable(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, oauthAvailable]);

  // Load and decrypt stored GitHub credentials on mount
  useEffect(() => {
    let isMounted = true;
    async function loadStoredCredentials() {
      try {
        if (typeof localStorage === 'undefined') return;
        const encToken = localStorage.getItem('jsonlink_github_token_enc');
        if (encToken) {
          const decrypted = await decryptSecret(encToken);
          if (isMounted && decrypted) {
            setToken(decrypted);
            loadAccountContext(decrypted);
            return;
          }
        }
        // Auto-migrate legacy plain-text token to AES-GCM encrypted vault
        const legacyToken = localStorage.getItem('jsonlink_github_token');
        if (legacyToken) {
          if (isMounted) setToken(legacyToken);
          const encrypted = await encryptSecret(legacyToken);
          if (encrypted) {
            localStorage.setItem('jsonlink_github_token_enc', encrypted);
            localStorage.removeItem('jsonlink_github_token');
          }
          if (isMounted) {
            loadAccountContext(legacyToken);
          }
        }
      } catch (err) {
        console.warn('Failed to load encrypted GitHub credentials:', err);
      }
    }
    loadStoredCredentials();
    return () => {
      isMounted = false;
    };
  }, []);

  // Branches & selected branch
  const [branches, setBranches] = useState<GitHubBranch[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string>('');

  // Pull / Import state
  const [discoveredFiles, setDiscoveredFiles] = useState<GitHubLocalesFile[]>([]);
  const [selectedFilePaths, setSelectedFilePaths] = useState<Set<string>>(new Set());
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isPulling, setIsPulling] = useState<boolean>(false);

  // Push / PR state
  const [targetFolder, setTargetFolder] = useState<string>('locales/');
  const [targetFormat, setTargetFormat] = useState<GitHubSyncFormat>('json-nested');
  const [newBranchName, setNewBranchName] = useState<string>('');
  const [prTitle, setPrTitle] = useState<string>('i18n: update translations via JSON Link');
  const [prBody, setPrBody] = useState<string>('');
  const [commitMessage, setCommitMessage] = useState<string>('i18n: sync translation updates');
  const [commitMode, setCommitMode] = useState<'pr' | 'direct'>('pr');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [prResult, setPrResult] = useState<GitHubPrResult | null>(null);
  const [copiedPrUrl, setCopiedPrUrl] = useState<boolean>(false);
  const [pulledPathByLang, setPulledPathByLang] = useState<Record<string, string>>({});
  const [pulledBaseline, setPulledBaseline] = useState<Record<string, Record<string, string>> | null>(null);
  const [pulledCommitSha, setPulledCommitSha] = useState<string | null>(null);
  const [remoteHeadSha, setRemoteHeadSha] = useState<string | null>(null);
  const [isCheckingRemote, setIsCheckingRemote] = useState<boolean>(false);
  const [onlyApproved, setOnlyApproved] = useState<boolean>(false);
  const [showDiffPreview, setShowDiffPreview] = useState<boolean>(true);

  // Status & error messages
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const persistProjectLink = (
    repoSlug: string,
    branchName?: string,
    folder?: string,
    format?: GitHubSyncFormat
  ) => {
    const saved = saveGitHubProjectLink(projectName || 'translations', {
      repo: repoSlug,
      branch: branchName || undefined,
      targetFolder: folder || undefined,
      targetFormat: format,
      lastSyncedAt: new Date().toISOString(),
    });
    setSavedLinks(listSavedGitHubProjectLinks());
    if (saved) {
      onSaveProjectGitHubConfig?.(saved);
    }
  };

  // Restore per-project GitHub repo/branch/folder/format when modal opens or project changes
  useEffect(() => {
    if (!isOpen) return;
    setSavedLinks(listSavedGitHubProjectLinks());
    const activeConfig =
      projectGitHubConfig || (projectName ? getSavedGitHubProjectLink(projectName) : undefined);

    if (activeConfig?.repo) {
      setRepoInput(activeConfig.repo);
      setSelectedBranch(activeConfig.branch || '');
      if (activeConfig.targetFolder) setTargetFolder(activeConfig.targetFolder);
      if (activeConfig.targetFormat) setTargetFormat(activeConfig.targetFormat);
    } else {
      try {
        const fallback = (typeof localStorage !== 'undefined' ? localStorage.getItem('jsonlink_github_repo') : '') || '';
        setRepoInput(fallback);
      } catch {}
    }
  }, [isOpen, projectName, projectGitHubConfig]);

  // Initial branch generation and informative PR body
  useEffect(() => {
    if (isOpen) {
      setNewBranchName(prev => prev || generateTranslationBranchName());
      setPrBody(
        buildDefaultPrBody({
          languages,
          itemsCount: items.length,
          targetFolder,
          targetFormat,
        })
      );
    }
  }, [isOpen, languages, items.length, targetFolder, targetFormat]);

  const handleSaveCredentials = async (
    newToken: string,
    newRepo: string,
    method: 'oauth' | 'pat' = authMethod || 'pat'
  ) => {
    try {
      if (typeof localStorage === 'undefined') return;
      if (newToken) {
        const encrypted = await encryptSecret(newToken);
        if (encrypted) {
          localStorage.setItem('jsonlink_github_token_enc', encrypted);
          localStorage.removeItem('jsonlink_github_token');
          localStorage.setItem('jsonlink_github_auth_method', method);
        } else {
          // Fail-closed: Never store sensitive Personal Access Tokens in plaintext
          localStorage.removeItem('jsonlink_github_token');
          setStatusMessage('Failed to securely encrypt token. Token was not saved.');
          setTimeout(() => setStatusMessage(null), 4000);
          return;
        }
      }
      if (newRepo) localStorage.setItem('jsonlink_github_repo', newRepo);
    } catch (err) {
      console.warn('Failed to save encrypted GitHub credentials:', err);
      setStatusMessage('Security error: Failed to encrypt credentials.');
      setTimeout(() => setStatusMessage(null), 4000);
    }
  };

  const handleGitHubOAuthSignIn = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsOAuthLoading(true);
    try {
      const result = await openGitHubOAuthPopup(oauthScope);
      setToken(result.token);
      setAuthMethod('oauth');
      await handleSaveCredentials(result.token, repoInput, 'oauth');
      await loadAccountContext(result.token, result.user);
      setStatusMessage(
        result.user?.login
          ? `Signed in as @${result.user.login}! Select a repository below to scan locales.`
          : 'Signed in with GitHub! Select a repository below to scan locales.'
      );
    } catch (err: any) {
      setErrorMessage(err?.message || 'GitHub OAuth sign-in failed.');
    } finally {
      setIsOAuthLoading(false);
    }
  };

  const handleClearCredentials = () => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('jsonlink_github_token');
        localStorage.removeItem('jsonlink_github_token_enc');
        localStorage.removeItem('jsonlink_github_repo');
        localStorage.removeItem('jsonlink_github_auth_method');
      }
    } catch {}
    setToken('');
    setAuthMethod(null);
    setConnectedUser(null);
    setUserRepos([]);
    setRepoInput('');
    setRepoDetails(null);
    setBranches([]);
    setDiscoveredFiles([]);
    setSelectedFilePaths(new Set());
    setPrResult(null);
    setStatusMessage('Disconnected GitHub credentials.');
    setTimeout(() => setStatusMessage(null), 3000);
  };

  // Connect & Verify Repository
  const handleConnectRepo = async () => {
    setErrorMessage(null);
    setStatusMessage(null);

    const repoRef = validateRepoString(repoInput);
    if (!repoRef) {
      setErrorMessage('Please enter a valid repository format like "owner/repo" or GitHub URL.');
      return;
    }

    if (!token.trim()) {
      setErrorMessage('Please enter a GitHub Personal Access Token (PAT).');
      return;
    }

    setIsScanning(true);
    try {
      handleSaveCredentials(token, repoInput);
      const info = await fetchRepositoryInfo(token, repoRef.owner, repoRef.repo);
      setRepoDetails(info);

      const branchList = await fetchRepositoryBranches(token, repoRef.owner, repoRef.repo);
      setBranches(branchList);
      const activeBranch = selectedBranch || info.defaultBranch;
      setSelectedBranch(activeBranch);
      const branchSha = branchList.find(b => b.name === activeBranch)?.commitSha || null;
      setPulledCommitSha(branchSha);
      setRemoteHeadSha(branchSha);

      // Auto-scan locales files in default branch
      const files = await discoverLocalesFiles(token, repoRef.owner, repoRef.repo, activeBranch);
      setDiscoveredFiles(files);
      setSelectedFilePaths(new Set(files.map(f => f.path)));

      // Auto-detect target folder if files found
      let nextFolder = targetFolder;
      if (files.length > 0) {
        const firstPath = files[0].path;
        const lastSlash = firstPath.lastIndexOf('/');
        if (lastSlash !== -1) {
          nextFolder = firstPath.slice(0, lastSlash + 1);
          setTargetFolder(nextFolder);
        }
      }

      persistProjectLink(`${repoRef.owner}/${repoRef.repo}`, activeBranch, nextFolder, targetFormat);
      setStatusMessage(`Connected to ${repoRef.owner}/${repoRef.repo}! Found ${files.length} localization files.`);
      setActiveTab('pull');
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to connect to GitHub.');
    } finally {
      setIsScanning(false);
    }
  };

  // Switch Branch & Rescan
  const handleBranchChange = async (newBranch: string) => {
    setSelectedBranch(newBranch);
    const repoRef = validateRepoString(repoInput);
    if (!repoRef || !token) return;

    setIsScanning(true);
    setErrorMessage(null);
    try {
      const files = await discoverLocalesFiles(token, repoRef.owner, repoRef.repo, newBranch);
      setDiscoveredFiles(files);
      setSelectedFilePaths(new Set(files.map(f => f.path)));
      const branchSha = branches.find(b => b.name === newBranch)?.commitSha || null;
      setPulledCommitSha(branchSha);
      setRemoteHeadSha(branchSha);
      persistProjectLink(`${repoRef.owner}/${repoRef.repo}`, newBranch, targetFolder, targetFormat);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to scan branch.');
    } finally {
      setIsScanning(false);
    }
  };

  // Toggle file selection
  const handleToggleFile = (path: string) => {
    setSelectedFilePaths(prev => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const handleSelectAllFiles = () => {
    setSelectedFilePaths(new Set(discoveredFiles.map(f => f.path)));
  };

  const handleDeselectAllFiles = () => {
    setSelectedFilePaths(new Set());
  };

  // Pull & Load into Spreadsheet
  const handlePullSelectedFiles = async () => {
    const repoRef = validateRepoString(repoInput);
    if (!repoRef || !token || !selectedBranch) {
      setErrorMessage('Missing repository or branch connection.');
      return;
    }

    const filesToFetch = discoveredFiles.filter(f => selectedFilePaths.has(f.path));
    if (filesToFetch.length === 0) {
      setErrorMessage('Please select at least one localization file to load.');
      return;
    }

    setIsPulling(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      let accumulatedItems: TranslationItem[] = [];
      let accumulatedLanguages: string[] = [];
      const pathByLang: Record<string, string> = {};

      for (const file of filesToFetch) {
        // Enforce strict security policy check
        if (!isAllowedLocalesPath(file.path)) {
          throw new Error(`Security Exception: "${file.path}" violates locales safety policy.`);
        }

        const rawContent = await fetchLocalesFileContent(
          token,
          repoRef.owner,
          repoRef.repo,
          file.path,
          selectedBranch
        );

        let langData: { [langCode: string]: Record<string, string> } = {};
        const ext = file.extension.toLowerCase();

        if (ext === '.json') {
          langData = parseJsonFile(rawContent, file.path);
        } else if (ext === '.arb') {
          const arb = parseArbFile(rawContent, file.path);
          langData = translationItemsToLangMap(arb.items, arb.languages);
        } else if (ext === '.yaml' || ext === '.yml') {
          langData = parseYamlFile(rawContent, file.path);
        } else if (ext === '.xml') {
          langData = applyLanguageHint(parseAndroidXml(rawContent, file.path), file.suggestedLanguage);
        } else if (ext === '.strings') {
          langData = applyLanguageHint(parseIosStrings(rawContent, file.path), file.suggestedLanguage);
        } else if (ext === '.xlf' || ext === '.xliff') {
          langData = applyLanguageHint(parseXliffFile(rawContent, file.path), file.suggestedLanguage);
        } else if (ext === '.po' || ext === '.pot') {
          langData = applyLanguageHint(parsePoFile(rawContent, file.path), file.suggestedLanguage);
        } else {
          langData = parseJsonFile(rawContent, file.path);
        }

        if (Object.keys(langData).length > 0) {
          for (const lang of Object.keys(langData)) {
            pathByLang[lang] = file.path;
          }
          const merged = mergeTranslations(accumulatedItems, accumulatedLanguages, langData);
          accumulatedItems = merged.items;
          accumulatedLanguages = merged.languages;
        }
      }

      if (accumulatedItems.length === 0) {
        throw new Error('No valid translation keys found in the selected files.');
      }

      setPulledPathByLang(pathByLang);
      const baseline: Record<string, Record<string, string>> = {};
      for (const item of accumulatedItems) {
        const entry: Record<string, string> = {};
        for (const lang of accumulatedLanguages) {
          const val = item[lang];
          if (typeof val === 'string') {
            entry[lang] = val;
          }
        }
        baseline[item.key] = entry;
      }
      setPulledBaseline(baseline);
      const branchSha = branches.find(b => b.name === selectedBranch)?.commitSha || null;
      if (branchSha) {
        setPulledCommitSha(branchSha);
        setRemoteHeadSha(branchSha);
      }
      const firstPulled = filesToFetch[0];
      if (firstPulled) {
        const slash = firstPulled.path.lastIndexOf('/');
        if (slash >= 0) {
          setTargetFolder(firstPulled.path.slice(0, slash + 1));
        }
        const pulledExt = firstPulled.extension.toLowerCase();
        if (pulledExt === '.arb') setTargetFormat('arb');
        else if (pulledExt === '.yaml' || pulledExt === '.yml') setTargetFormat('yaml');
        else if (pulledExt === '.xml') setTargetFormat('xml');
        else if (pulledExt === '.strings') setTargetFormat('strings');
        else setTargetFormat('json-nested');
      }

      onImportTranslations(accumulatedItems, accumulatedLanguages);
      setStatusMessage(`Successfully pulled ${filesToFetch.length} files (${accumulatedItems.length} keys) into workspace!`);
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to pull localization files.');
    } finally {
      setIsPulling(false);
    }
  };

  const hasRemoteConflict = Boolean(
    pulledCommitSha && remoteHeadSha && pulledCommitSha !== remoteHeadSha
  );

  const handleCheckRemoteUpdates = async () => {
    const repoRef = validateRepoString(repoInput);
    if (!repoRef || !token || !selectedBranch) return;
    setIsCheckingRemote(true);
    try {
      const latestBranches = await fetchRepositoryBranches(token, repoRef.owner, repoRef.repo);
      setBranches(latestBranches);
      const latestSha = latestBranches.find(b => b.name === selectedBranch)?.commitSha || null;
      setRemoteHeadSha(latestSha);
    } catch {
      // Non-fatal check
    } finally {
      setIsCheckingRemote(false);
    }
  };

  const handleSwitchToPrTab = () => {
    if (!repoDetails) return;
    setActiveTab('pr');
    if (pulledCommitSha) {
      handleCheckRemoteUpdates();
    }
  };

  const handleRePullAndMerge = async () => {
    const repoRef = validateRepoString(repoInput);
    if (!repoRef || !token || !selectedBranch) return;
    setIsPulling(true);
    setErrorMessage(null);
    try {
      const files =
        discoveredFiles.length > 0
          ? discoveredFiles.filter(f => selectedFilePaths.has(f.path))
          : await discoverLocalesFiles(token, repoRef.owner, repoRef.repo, selectedBranch);
      if (files.length === 0) {
        setActiveTab('pull');
        return;
      }

      let accumulatedItems: TranslationItem[] = [];
      let accumulatedLanguages: string[] = [];
      const pathByLang: Record<string, string> = {};

      for (const file of files) {
        if (!isAllowedLocalesPath(file.path)) continue;
        const rawContent = await fetchLocalesFileContent(
          token,
          repoRef.owner,
          repoRef.repo,
          file.path,
          selectedBranch
        );
        let langData: { [langCode: string]: Record<string, string> } = {};
        const ext = file.extension.toLowerCase();
        if (ext === '.json') langData = parseJsonFile(rawContent, file.path);
        else if (ext === '.arb') {
          const arb = parseArbFile(rawContent, file.path);
          langData = translationItemsToLangMap(arb.items, arb.languages);
        } else if (ext === '.yaml' || ext === '.yml') langData = parseYamlFile(rawContent, file.path);
        else if (ext === '.xml') langData = applyLanguageHint(parseAndroidXml(rawContent, file.path), file.suggestedLanguage);
        else if (ext === '.strings') langData = applyLanguageHint(parseIosStrings(rawContent, file.path), file.suggestedLanguage);
        else if (ext === '.xlf' || ext === '.xliff') langData = applyLanguageHint(parseXliffFile(rawContent, file.path), file.suggestedLanguage);
        else if (ext === '.po' || ext === '.pot') langData = applyLanguageHint(parsePoFile(rawContent, file.path), file.suggestedLanguage);
        else langData = parseJsonFile(rawContent, file.path);

        if (Object.keys(langData).length > 0) {
          for (const lang of Object.keys(langData)) pathByLang[lang] = file.path;
          const merged = mergeTranslations(accumulatedItems, accumulatedLanguages, langData);
          accumulatedItems = merged.items;
          accumulatedLanguages = merged.languages;
        }
      }

      if (accumulatedItems.length > 0) {
        setPulledPathByLang(pathByLang);
        const baseline: Record<string, Record<string, string>> = {};
        for (const item of accumulatedItems) {
          const entry: Record<string, string> = {};
          for (const lang of accumulatedLanguages) {
            const val = item[lang];
            if (typeof val === 'string') entry[lang] = val;
          }
          baseline[item.key] = entry;
        }
        setPulledBaseline(baseline);
        if (remoteHeadSha) {
          setPulledCommitSha(remoteHeadSha);
        }
        onImportTranslations(accumulatedItems, accumulatedLanguages);
        onClose();
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to pull latest remote translations.');
    } finally {
      setIsPulling(false);
    }
  };

  const exportItems = useMemo(
    () => (onlyApproved ? items.filter(it => it.status === 'approved') : items),
    [items, onlyApproved]
  );

  const approvedCount = useMemo(
    () => items.filter(it => it.status === 'approved').length,
    [items]
  );

  const prDiffSummary = useMemo(() => {
    if (!pulledBaseline) {
      return {
        hasBaseline: false,
        added: exportItems.map(it => it.key),
        modified: [] as string[],
        removed: [] as string[],
      };
    }
    const added: string[] = [];
    const modified: string[] = [];
    const currentKeySet = new Set<string>();

    for (const item of exportItems) {
      currentKeySet.add(item.key);
      const prev = pulledBaseline[item.key];
      if (!prev) {
        added.push(item.key);
      } else {
        const changed = languages.some(lang => (item[lang] || '') !== (prev[lang] || ''));
        if (changed) {
          modified.push(item.key);
        }
      }
    }

    const removed = Object.keys(pulledBaseline).filter(k => !currentKeySet.has(k));
    return { hasBaseline: true, added, modified, removed };
  }, [pulledBaseline, exportItems, languages]);

  // Generate serialized file payloads for Push / PR
  const prepareFilesForCommit = (): Array<{ path: string; content: string }> => {
    const folder = targetFolder.trim().replace(/^\/+/, '');
    const cleanFolder = folder.endsWith('/') ? folder : `${folder}/`;
    const files: Array<{ path: string; content: string }> = [];

    const formatFromPath = (path: string): typeof targetFormat => {
      const lower = path.toLowerCase();
      if (lower.endsWith('.arb')) return 'arb';
      if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return 'yaml';
      if (lower.endsWith('.xml')) return 'xml';
      if (lower.endsWith('.strings')) return 'strings';
      if (lower.endsWith('.xlf') || lower.endsWith('.xliff')) return 'xliff';
      if (lower.endsWith('.po') || lower.endsWith('.pot')) return 'po';
      return targetFormat === 'json-flat' ? 'json-flat' : 'json-nested';
    };

    const sourceLang = languages.includes('en') ? 'en' : languages[0] || 'en';

    for (const lang of languages) {
      const existingPath = pulledPathByLang[lang];
      const format = existingPath ? formatFromPath(existingPath) : targetFormat;
      let fileName = `${lang}.json`;
      let content = '';

      if (format === 'json-nested') {
        fileName = `${lang}.json`;
        const data = generateLanguageJsonData(exportItems, lang, true);
        content = JSON.stringify(data, null, 2);
      } else if (format === 'json-flat') {
        fileName = `${lang}.json`;
        const data = generateLanguageJsonData(exportItems, lang, false);
        content = JSON.stringify(data, null, 2);
      } else if (format === 'arb') {
        fileName = `app_${lang}.arb`;
        const data = generateArbData(exportItems, lang);
        content = JSON.stringify(data, null, 2);
      } else if (format === 'yaml') {
        fileName = `${lang}.yaml`;
        const data = generateLanguageJsonData(exportItems, lang, true);
        content = objectToYaml(data);
      } else if (format === 'xml') {
        fileName = `strings_${lang}.xml`;
        content = generateAndroidXml(exportItems, lang);
      } else if (format === 'strings') {
        fileName = `${lang}.strings`;
        content = generateIosStrings(exportItems, lang);
      } else if (format === 'xliff') {
        fileName = `messages_${lang}.xlf`;
        content = generateXliff(exportItems, lang, sourceLang);
      } else if (format === 'po') {
        fileName = `${lang}.po`;
        content = generatePo(exportItems, lang, sourceLang);
      }

      const filePath = existingPath || `${cleanFolder}${fileName}`;

      // Strict Security Verification
      if (!isAllowedLocalesPath(filePath)) {
        throw new Error(`Security Policy Violation: Target path "${filePath}" is not an authorized localization file.`);
      }

      files.push({ path: filePath, content });
    }

    return files;
  };

  // Create Pull Request or Direct Commit
  const handleSubmitPush = async () => {
    const repoRef = validateRepoString(repoInput);
    if (!repoRef || !token || !selectedBranch) {
      setErrorMessage('Please connect to a repository and select a branch first.');
      return;
    }

    if (exportItems.length === 0 || languages.length === 0) {
      setErrorMessage(
        onlyApproved
          ? 'No approved translation keys available to commit.'
          : 'Spreadsheet is empty. Nothing to commit.'
      );
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setPrResult(null);

    try {
      const filesToCommit = prepareFilesForCommit();

      if (commitMode === 'pr') {
        const result = await createPullRequestWithLocales({
          token,
          owner: repoRef.owner,
          repo: repoRef.repo,
          baseBranch: selectedBranch,
          newBranchName: newBranchName.trim(),
          prTitle: prTitle.trim(),
          prBody: prBody.trim(),
          commitMessage: commitMessage.trim(),
          files: filesToCommit,
        });

        if (!result.success) {
          throw new Error(result.error || 'Failed to open Pull Request.');
        }

        setPrResult(result);
        persistProjectLink(`${repoRef.owner}/${repoRef.repo}`, selectedBranch, targetFolder, targetFormat);
        setStatusMessage(`Pull Request #${result.pullRequestNumber} opened successfully!`);
      } else {
        const result = await commitLocalesDirectly({
          token,
          owner: repoRef.owner,
          repo: repoRef.repo,
          branch: selectedBranch,
          commitMessage: commitMessage.trim(),
          files: filesToCommit,
        });

        if (!result.success) {
          throw new Error(result.error || 'Failed to commit directly.');
        }

        persistProjectLink(`${repoRef.owner}/${repoRef.repo}`, selectedBranch, targetFolder, targetFormat);
        setStatusMessage(`Committed ${filesToCommit.length} localization files directly to "${selectedBranch}"!`);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Operation failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyPrUrl = () => {
    if (prResult?.pullRequestUrl) {
      navigator.clipboard.writeText(prResult.pullRequestUrl);
      setCopiedPrUrl(true);
      setTimeout(() => setCopiedPrUrl(false), 2000);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-foreground flex items-center gap-2">
            <span>GitHub Localization Sync &amp; PR</span>
            <Badge variant="outline" className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 border-emerald-500/30 gap-1 py-0 h-4.5">
              <ShieldCheck className="size-3" />
              Locales-Only Lock
            </Badge>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground mt-0.5">
            Pull existing translation files from GitHub, edit in spreadsheet, and open Pull Requests directly from your browser.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4 text-xs overflow-x-hidden">
          {/* Locales-Only Security Shield Callout */}
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-start gap-2.5">
            <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
            <div className="text-[11px] leading-relaxed">
              <strong>Strict Locales-Only Safety Guard:</strong> JSON Link enforces a strict client-side path filter that only accesses authorized translation files (<code className="font-mono text-xs">.json</code>, <code className="font-mono text-xs">.arb</code>, <code className="font-mono text-xs">.yaml</code>, <code className="font-mono text-xs">.xml</code>, <code className="font-mono text-xs">.strings</code>, <code className="font-mono text-xs">.xlf</code>, <code className="font-mono text-xs">.po</code>). Non-localization files (source code, configs, CI workflows, secrets) are permanently blocked by the app filter from being read or written.
            </div>
          </div>

          {/* Feedback & Error alerts */}
          {errorMessage && (
            <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive flex items-start gap-2 text-xs">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {statusMessage && (
            <div className="p-3 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-start gap-2 text-xs">
              <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* Underline Tabs Navigation */}
          <div className="grid grid-cols-3 border-b border-border w-full">
            <button
              type="button"
              onClick={() => setActiveTab('connect')}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer text-center min-w-0 ${
                activeTab === 'connect'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <span className="truncate">1. Connect Repo</span>
            </button>
            <button
              type="button"
              onClick={() => repoDetails && setActiveTab('pull')}
              disabled={!repoDetails}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer text-center min-w-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                activeTab === 'pull'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <span className="truncate">2. Pull Locales</span>
              {discoveredFiles.length > 0 && (
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-primary/10 text-primary font-mono shrink-0 hidden sm:inline">
                  {discoveredFiles.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleSwitchToPrTab}
              disabled={!repoDetails}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer text-center min-w-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                activeTab === 'pr'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <span className="truncate">3. Push &amp; Open PR</span>
            </button>
          </div>

          <Tabs value={activeTab} onValueChange={v => setActiveTab(v as any)} className="w-full">

            {/* TAB 1: CONNECT */}
            <TabsContent value="connect" className="flex flex-col gap-4 pt-3.5">
              {/* Connected Account Banner OR 1-Click GitHub OAuth */}
              {connectedUser ? (
                <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {connectedUser.avatarUrl ? (
                      <img
                        src={connectedUser.avatarUrl}
                        alt={connectedUser.login}
                        className="size-8 rounded-full border border-border shrink-0"
                      />
                    ) : (
                      <div className="size-8 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                        <GithubIcon className="size-4 text-primary" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-foreground truncate">
                          @{connectedUser.login}
                        </span>
                        <Badge variant="outline" className="text-[10px] py-0 h-4 font-mono text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                          {authMethod === 'oauth' ? 'Connected via GitHub OAuth' : 'Connected via PAT'}
                        </Badge>
                      </div>
                      {connectedUser.name && (
                        <p className="text-[11px] text-muted-foreground truncate">{connectedUser.name}</p>
                      )}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleClearCredentials}
                    className="h-7 px-2.5 text-[11px] gap-1 shrink-0 cursor-pointer"
                  >
                    <LogOut className="size-3" />
                    Disconnect
                  </Button>
                </div>
              ) : (
                <div className="p-3.5 rounded-lg border border-border bg-muted/30 flex flex-col gap-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-foreground">
                        Sign in with GitHub OAuth
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        One-click popup sign-in with automatic repository picker. Token stays AES-GCM encrypted in this browser.
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleGitHubOAuthSignIn}
                      disabled={isOAuthLoading || oauthAvailable === false}
                      className="h-8 px-3.5 text-xs font-semibold gap-1.5 shrink-0 cursor-pointer"
                    >
                      {isOAuthLoading ? (
                        <RefreshCw className="size-3.5 animate-spin" />
                      ) : (
                        <GithubIcon className="size-3.5" />
                      )}
                      <span>{isOAuthLoading ? 'Waiting for GitHub...' : 'Continue with GitHub'}</span>
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/50">
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span>Scope:</span>
                      <button
                        type="button"
                        onClick={() => setOauthScope('repo')}
                        className={`px-2 py-0.5 rounded border text-[10px] font-medium cursor-pointer transition-colors ${
                          oauthScope === 'repo'
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border/60 bg-background text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Public &amp; Private repos
                      </button>
                      <button
                        type="button"
                        onClick={() => setOauthScope('public_repo')}
                        className={`px-2 py-0.5 rounded border text-[10px] font-medium cursor-pointer transition-colors ${
                          oauthScope === 'public_repo'
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border/60 bg-background text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Public repos only
                      </button>
                    </div>

                    {oauthAvailable === false && (
                      <span className="text-[10px] text-amber-600 dark:text-amber-400">
                        OAuth env vars not configured on this host — use PAT below.
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-border/70" />
                <span className="shrink mx-3 text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                  Or connect with a Personal Access Token (PAT)
                </span>
                <div className="flex-grow border-t border-border/70" />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="github-pat-input" className="text-xs font-semibold text-foreground">
                    GitHub Personal Access Token (PAT)
                  </label>
                  <a
                    href="https://github.com/settings/tokens/new?scopes=repo&description=JSON+Link+Translation+Sync"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-primary hover:underline inline-flex items-center gap-1 font-normal cursor-pointer"
                  >
                    Generate token
                    <ExternalLink className="size-2.5" />
                  </a>
                </div>
                <div className="relative">
                  <Input
                    id="github-pat-input"
                    type={showToken ? 'text' : 'password'}
                    value={token}
                    onChange={e => {
                      setToken(e.target.value);
                      if (authMethod !== 'pat') setAuthMethod('pat');
                    }}
                    placeholder="ghp_xxxxxxxxxxxxxxxxxxxx or github_pat_xxxx..."
                    className="pr-9 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken(!showToken)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {showToken ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>

                {/* Token Scope & Privacy Guidance Note */}
                <div className="p-3 rounded-lg bg-muted/50 border border-border/60 text-[11px] text-muted-foreground leading-relaxed flex flex-col gap-2 mt-0.5">
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Lightbulb className="size-3.5 text-primary shrink-0" />
                    <span>Token Scope vs. App Filter</span>
                  </div>
                  <p>
                    GitHub tokens require <code className="font-mono text-[10px] px-1 py-0.5 rounded bg-background border border-border/50 text-foreground font-semibold">repo</code> scope (or <code className="font-mono text-[10px] px-1 py-0.5 rounded bg-background border border-border/50 text-foreground">public_repo</code> for public repos, or a fine-grained PAT with <code className="font-mono text-[10px] px-1 py-0.5 rounded bg-background border border-border/50 text-foreground">Contents</code> &amp; <code className="font-mono text-[10px] px-1 py-0.5 rounded bg-background border border-border/50 text-foreground">Pull requests</code>). While the token grant covers repository access on GitHub, <strong>JSON Link&apos;s client-side app filter strictly restricts all operations to translation files only</strong>.
                  </p>
                  <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-[10px] leading-relaxed flex items-start gap-1.5">
                    <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <strong>Device vault:</strong> Your token is AES-GCM encrypted with a key that stays on this browser (IndexedDB), then stored locally. Calls go to GitHub&apos;s REST API only. Click &quot;Disconnect Token&quot; anytime to wipe it.
                    </div>
                  </div>
                </div>
              </div>

              {savedLinks.length > 0 && (
                <div className="border border-border rounded-lg bg-muted/20 overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-muted/40 border-b border-border flex items-center justify-between text-[10px] font-semibold text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Bookmark className="size-3 text-primary" />
                      Saved Project Connections ({savedLinks.length})
                    </span>
                    <span>Click to apply</span>
                  </div>
                  <div className="max-h-32 overflow-y-auto divide-y divide-border/50">
                    {savedLinks.map(link => {
                      const isCurrentProject =
                        Boolean(projectName) &&
                        link.projectName.toLowerCase() === projectName!.trim().toLowerCase();
                      const isApplied =
                        repoInput.trim().toLowerCase() === link.config.repo.toLowerCase();
                      return (
                        <div
                          key={link.projectName}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs transition-colors ${
                            isApplied ? 'bg-primary/10' : 'hover:bg-muted/50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setRepoInput(link.config.repo);
                              if (link.config.branch) setSelectedBranch(link.config.branch);
                              if (link.config.targetFolder) setTargetFolder(link.config.targetFolder);
                              if (link.config.targetFormat) setTargetFormat(link.config.targetFormat);
                              setStatusMessage(`Applied saved connection for "${link.projectName}" (${link.config.repo}).`);
                            }}
                            className="flex-1 min-w-0 text-left flex flex-col gap-0.5 cursor-pointer"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-foreground truncate">
                                {link.projectName}
                              </span>
                              {isCurrentProject && (
                                <Badge variant="secondary" className="text-[9px] px-1 py-0 h-4 shrink-0">
                                  Current
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground truncate">
                              <span className="truncate">{link.config.repo}</span>
                              {link.config.branch && <span>• {link.config.branch}</span>}
                              {link.config.targetFolder && <span>• {link.config.targetFolder}</span>}
                            </div>
                          </button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove saved connection for ${link.projectName}`}
                            onClick={() => {
                              deleteGitHubProjectLink(link.projectName);
                              setSavedLinks(listSavedGitHubProjectLinks());
                              if (isCurrentProject) {
                                onSaveProjectGitHubConfig?.(undefined);
                              }
                            }}
                            className="size-6 text-muted-foreground hover:text-destructive shrink-0 cursor-pointer"
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="github-repo-input" className="text-xs font-semibold text-foreground">Target Repository</label>
                  {isLoadingRepos && (
                    <span className="text-[10px] text-muted-foreground inline-flex items-center gap-1">
                      <RefreshCw className="size-3 animate-spin" />
                      Loading your repositories...
                    </span>
                  )}
                </div>
                <Input
                  id="github-repo-input"
                  type="text"
                  value={repoInput}
                  onChange={e => setRepoInput(e.target.value)}
                  placeholder="owner/repo (e.g. facebook/react or https://github.com/...)"
                  className="font-mono text-xs"
                />

                {userRepos.length > 0 && (
                  <div className="border border-border rounded-lg bg-background/60 overflow-hidden">
                    <div className="px-2.5 py-1.5 bg-muted/40 border-b border-border flex items-center justify-between text-[10px] font-semibold text-muted-foreground">
                      <span>Your Repositories ({userRepos.length})</span>
                      <span>Click to select</span>
                    </div>
                    <div className="max-h-36 overflow-y-auto divide-y divide-border/50">
                      {userRepos
                        .filter(
                          (r) =>
                            !repoInput.trim() ||
                            r.fullName.toLowerCase().includes(repoInput.trim().toLowerCase()) ||
                            repoInput.includes('/')
                        )
                        .slice(0, 20)
                        .map((r) => {
                          const isSelected = repoInput.trim().toLowerCase() === r.fullName.toLowerCase();
                          return (
                            <button
                              key={r.fullName}
                              type="button"
                              onClick={() => setRepoInput(r.fullName)}
                              className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-primary/10 text-primary font-semibold'
                                  : 'hover:bg-muted/50 text-foreground'
                              }`}
                            >
                              <span className="font-mono truncate flex items-center gap-1.5">
                                {r.isPrivate ? (
                                  <Lock className="size-3 text-amber-500 shrink-0" />
                                ) : (
                                  <Globe className="size-3 text-muted-foreground shrink-0" />
                                )}
                                <span className="truncate">{r.fullName}</span>
                              </span>
                              <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                                {r.defaultBranch}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              {branches.length > 0 && (
                <div className="flex flex-col gap-2">
                  <label htmlFor="github-branch-select" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <GitBranch className="size-3.5 text-muted-foreground" />
                    Target Branch
                  </label>
                  <select
                    id="github-branch-select"
                    value={selectedBranch}
                    onChange={e => handleBranchChange(e.target.value)}
                    className="w-full px-3 py-1.5 bg-background border border-border rounded-md text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    {branches.map(b => (
                      <option key={b.name} value={b.name}>
                        {b.name} {b.name === repoDetails?.defaultBranch ? '(default)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                {token && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleClearCredentials}
                    className="text-xs text-muted-foreground hover:text-destructive cursor-pointer"
                  >
                    Disconnect Token
                  </Button>
                )}
                <div className="ml-auto flex items-center gap-2">
                  <Button
                    type="button"
                    onClick={handleConnectRepo}
                    disabled={isScanning || !token || !repoInput}
                    className="gap-2 text-xs font-semibold cursor-pointer shadow-xs"
                  >
                    {isScanning ? (
                      <>
                        <RefreshCw className="size-3.5 animate-spin" />
                        Scanning Locales...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="size-3.5" />
                        Connect &amp; Scan Locales
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </TabsContent>

            {/* TAB 2: PULL / IMPORT */}
            <TabsContent value="pull" className="space-y-4 pt-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-foreground">Discovered Localization Files</h4>
                  <p className="text-[11px] text-muted-foreground">
                    Select the files you want to import into your spreadsheet workspace.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleSelectAllFiles}
                    className="h-7 text-[11px] cursor-pointer"
                  >
                    Select All
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDeselectAllFiles}
                    className="h-7 text-[11px] cursor-pointer"
                  >
                    Deselect All
                  </Button>
                </div>
              </div>

              {discoveredFiles.length === 0 ? (
                <div className="p-8 text-center rounded-lg border border-dashed border-border text-muted-foreground">
                  <FileCode2 className="size-8 mx-auto mb-2 opacity-50" />
                  <p className="font-medium text-xs">No localization files found in branch "{selectedBranch}".</p>
                  <p className="text-[11px] mt-1">
                    Try switching branch or make sure your translation files are located in <code className="font-mono">locales/</code>, <code className="font-mono">i18n/</code>, or named like <code className="font-mono">en.json</code>.
                  </p>
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto border border-border rounded-lg divide-y divide-border/60 bg-card/50">
                  {discoveredFiles.map(file => {
                    const isSelected = selectedFilePaths.has(file.path);
                    return (
                      <label
                        key={file.path}
                        className={`flex items-center justify-between p-2.5 hover:bg-muted/40 cursor-pointer transition-colors ${
                          isSelected ? 'bg-primary/5' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => handleToggleFile(file.path)}
                          />
                          <div className="min-w-0">
                            <p className="font-mono text-xs font-semibold text-foreground truncate">{file.path}</p>
                            <p className="text-[10px] text-muted-foreground">
                              {(file.size / 1024).toFixed(1)} KB
                            </p>
                          </div>
                        </div>
                        {file.suggestedLanguage && (
                          <Badge variant="secondary" className="font-mono text-[10px] uppercase">
                            {file.suggestedLanguage}
                          </Badge>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-muted-foreground">
                  {selectedFilePaths.size} of {discoveredFiles.length} files selected
                </span>
                <Button
                  type="button"
                  onClick={handlePullSelectedFiles}
                  disabled={isPulling || selectedFilePaths.size === 0}
                  className="gap-2 text-xs font-semibold cursor-pointer shadow-xs"
                >
                  {isPulling ? (
                    <>
                      <RefreshCw className="size-3.5 animate-spin" />
                      Pulling &amp; Merging...
                    </>
                  ) : (
                    <>
                      <Download className="size-3.5" />
                      Load Selected into Spreadsheet
                    </>
                  )}
                </Button>
              </div>
            </TabsContent>

            {/* TAB 3: PUSH & OPEN PR */}
            <TabsContent value="pr" className="flex flex-col gap-4 pt-3.5">
              {/* Success Card if PR Opened */}
              {prResult && prResult.success && prResult.pullRequestUrl && (
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                    <CheckCircle2 className="size-5" />
                    <span>Pull Request Created Successfully!</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Your translations have been committed to branch <code className="font-mono font-semibold text-foreground">{prResult.branchName}</code> and Pull Request <strong>#{prResult.pullRequestNumber}</strong> is ready on GitHub.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={prResult.pullRequestUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground font-semibold text-xs rounded-md shadow-xs hover:bg-primary/90 transition-colors cursor-pointer"
                    >
                      <ExternalLink className="size-3.5" />
                      View Pull Request on GitHub
                    </a>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCopyPrUrl}
                      className="h-8 gap-1.5 text-xs cursor-pointer"
                    >
                      {copiedPrUrl ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
                      {copiedPrUrl ? 'Copied Link' : 'Copy PR URL'}
                    </Button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="github-target-folder" className="text-xs font-semibold text-foreground">Target Directory in Repo</label>
                  <Input
                    id="github-target-folder"
                    type="text"
                    value={targetFolder}
                    onChange={e => setTargetFolder(e.target.value)}
                    placeholder="locales/ or assets/i18n/"
                    className="font-mono text-xs"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="github-file-format" className="text-xs font-semibold text-foreground">File Format</label>
                  <select
                    id="github-file-format"
                    value={targetFormat}
                    onChange={e => setTargetFormat(e.target.value as any)}
                    className="w-full px-3 py-1.5 bg-background border border-border rounded-md text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="json-nested">Nested JSON ({'{ "app": { "title": "" } }'})</option>
                    <option value="json-flat">Flat JSON ({'{ "app.title": "" }'})</option>
                    <option value="arb">Flutter ARB (app_en.arb)</option>
                    <option value="yaml">YAML (en.yaml)</option>
                    <option value="xml">Android XML (strings_en.xml)</option>
                    <option value="strings">iOS Strings (en.strings)</option>
                    <option value="xliff">XLIFF 1.2 (messages_en.xlf)</option>
                    <option value="po">GNU gettext PO (en.po)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-foreground flex items-center justify-between">
                  <span>Commit Mode</span>
                  <span className="inline-flex items-center gap-2 text-[10px] text-muted-foreground">
                    <span>Base: {selectedBranch}</span>
                    {pulledCommitSha && (
                      <button
                        type="button"
                        onClick={handleCheckRemoteUpdates}
                        disabled={isCheckingRemote}
                        className="inline-flex items-center gap-1 text-primary hover:underline cursor-pointer disabled:opacity-50"
                        title="Check remote branch for newer commits"
                      >
                        <RefreshCw className={`size-2.5 ${isCheckingRemote ? 'animate-spin' : ''}`} />
                        <span>Check Remote</span>
                      </button>
                    )}
                  </span>
                </span>
                {hasRemoteConflict && pulledCommitSha && remoteHeadSha && (
                  <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-start gap-2 min-w-0">
                      <AlertCircle className="size-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                      <span>
                        Remote branch <code className="font-mono font-semibold">{selectedBranch}</code> has newer commits since you pulled (
                        <code className="font-mono">{pulledCommitSha.slice(0, 7)}</code> →{' '}
                        <code className="font-mono">{remoteHeadSha.slice(0, 7)}</code>).
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isPulling}
                      onClick={handleRePullAndMerge}
                      className="h-6 px-2 text-[10px] shrink-0 cursor-pointer border-amber-500/40"
                    >
                      {isPulling ? 'Pulling...' : 'Re-Pull & Merge'}
                    </Button>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCommitMode('pr')}
                    className={`p-2.5 rounded-lg border text-left cursor-pointer transition-all ${
                      commitMode === 'pr'
                        ? 'border-primary bg-primary/5 text-foreground'
                        : 'border-border text-muted-foreground hover:bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold text-xs">
                      <GitPullRequest className="size-3.5 text-primary" />
                      Create Pull Request (Recommended)
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Pushes to a new feature branch and opens a PR for review.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCommitMode('direct')}
                    className={`p-2.5 rounded-lg border text-left cursor-pointer transition-all ${
                      commitMode === 'direct'
                        ? 'border-primary bg-primary/5 text-foreground'
                        : 'border-border text-muted-foreground hover:bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold text-xs">
                      <GitBranch className="size-3.5 text-amber-500" />
                      Direct Commit
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Directly commits to "{selectedBranch}" (Repo maintainers).
                    </p>
                  </button>
                </div>
              </div>

              {commitMode === 'pr' && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="github-new-branch" className="text-xs font-semibold text-foreground">New Feature Branch Name</label>
                    <Input
                      id="github-new-branch"
                      type="text"
                      value={newBranchName}
                      onChange={e => setNewBranchName(e.target.value)}
                      placeholder="jsonlink/translations-2026..."
                      className="font-mono text-xs"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="github-pr-title" className="text-xs font-semibold text-foreground">Pull Request Title</label>
                    <Input
                      id="github-pr-title"
                      type="text"
                      value={prTitle}
                      onChange={e => setPrTitle(e.target.value)}
                      className="text-xs"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="github-pr-body" className="text-xs font-semibold text-foreground">Pull Request Description</label>
                      <button
                        type="button"
                        onClick={() =>
                          setPrBody(
                            buildDefaultPrBody({
                              languages,
                              itemsCount: items.length,
                              targetFolder,
                              targetFormat,
                            })
                          )
                        }
                        className="text-[10px] text-primary hover:underline cursor-pointer"
                      >
                        Reset Template
                      </button>
                    </div>
                    <textarea
                      id="github-pr-body"
                      rows={5}
                      value={prBody}
                      onChange={e => setPrBody(e.target.value)}
                      className="w-full px-3 py-2 bg-background border border-border rounded-md text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary leading-relaxed resize-y"
                      placeholder="Summary of changes..."
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Automatically summarizes modified keys, files, security guarantees, and Co-worked by JSON Link badge.
                    </p>
                  </div>
                </>
              )}

              {commitMode === 'direct' && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="github-commit-message" className="text-xs font-semibold text-foreground">Commit Message</label>
                  <Input
                    id="github-commit-message"
                    type="text"
                    value={commitMessage}
                    onChange={e => setCommitMessage(e.target.value)}
                    className="text-xs"
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-border bg-background/60">
                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                  <Checkbox
                    checked={onlyApproved}
                    onCheckedChange={checked => setOnlyApproved(Boolean(checked))}
                  />
                  <span>
                    Only include <strong>Approved</strong> keys ({approvedCount}/{items.length})
                  </span>
                </label>
                <Badge variant="outline" className="text-[10px] font-mono">
                  {exportItems.length} exporting
                </Badge>
              </div>

              <div className="border border-border rounded-lg bg-muted/25 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowDiffPreview(prev => !prev)}
                  className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-foreground hover:bg-muted/40 transition-colors cursor-pointer"
                >
                  <span>Pre-PR Changes Preview</span>
                  <div className="flex items-center gap-1.5 font-mono text-[10px]">
                    <span className="text-emerald-600 dark:text-emerald-400">+{prDiffSummary.added.length}</span>
                    <span className="text-amber-600 dark:text-amber-400">~{prDiffSummary.modified.length}</span>
                    <span className="text-destructive">-{prDiffSummary.removed.length}</span>
                  </div>
                </button>
                {showDiffPreview && (
                  <div className="px-3 pb-2.5 pt-1 border-t border-border/60 text-[11px] space-y-1.5">
                    {prDiffSummary.added.length === 0 &&
                    prDiffSummary.modified.length === 0 &&
                    prDiffSummary.removed.length === 0 ? (
                      <p className="text-muted-foreground">No key changes detected compared to pulled baseline.</p>
                    ) : (
                      <>
                        {prDiffSummary.added.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">Added:</span>
                            {prDiffSummary.added.slice(0, 6).map(k => (
                              <code key={k} className="px-1 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-mono text-[10px]">
                                {k}
                              </code>
                            ))}
                            {prDiffSummary.added.length > 6 && (
                              <span className="text-muted-foreground">+{prDiffSummary.added.length - 6} more</span>
                            )}
                          </div>
                        )}
                        {prDiffSummary.modified.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="font-semibold text-amber-600 dark:text-amber-400">Modified:</span>
                            {prDiffSummary.modified.slice(0, 6).map(k => (
                              <code key={k} className="px-1 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 font-mono text-[10px]">
                                {k}
                              </code>
                            ))}
                            {prDiffSummary.modified.length > 6 && (
                              <span className="text-muted-foreground">+{prDiffSummary.modified.length - 6} more</span>
                            )}
                          </div>
                        )}
                        {prDiffSummary.removed.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="font-semibold text-destructive">Removed:</span>
                            {prDiffSummary.removed.slice(0, 6).map(k => (
                              <code key={k} className="px-1 py-0.5 rounded bg-destructive/10 text-destructive font-mono text-[10px]">
                                {k}
                              </code>
                            ))}
                            {prDiffSummary.removed.length > 6 && (
                              <span className="text-muted-foreground">+{prDiffSummary.removed.length - 6} more</span>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="p-3 bg-muted/40 rounded-lg border border-border/80 flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold text-foreground">Ready to Export:</p>
                  <p className="text-muted-foreground text-[11px] mt-0.5">
                    {languages.length} languages ({languages.join(', ')}) · {exportItems.length} translation keys
                  </p>
                </div>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {languages.length} Files
                </Badge>
              </div>

              <div className="flex items-center justify-end pt-2">
                <Button
                  type="button"
                  onClick={handleSubmitPush}
                  disabled={isSubmitting || exportItems.length === 0}
                  className="gap-2 text-xs font-semibold cursor-pointer shadow-xs"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="size-3.5 animate-spin" />
                      {commitMode === 'pr' ? 'Creating Pull Request...' : 'Committing Files...'}
                    </>
                  ) : commitMode === 'pr' ? (
                    <>
                      <GitPullRequest className="size-3.5" />
                      Open Pull Request
                    </>
                  ) : (
                    <>
                      <GitBranch className="size-3.5" />
                      Commit to Branch
                    </>
                  )}
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </DialogBody>

        <DialogFooter className="border-t border-border pt-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="text-xs cursor-pointer">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
