import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  parseProjectFile,
  saveLocalDraft,
  loadLocalDraft,
  loadLocalDraftAsync,
  pickNewerDraft,
  clearLocalDraft,
  buildProjectFileContent,
  isProjectFileEncrypted,
  decryptProjectFile,
  recordRecentProject,
  listRecentProjects,
  deleteRecentProject,
  clearRecentProjects,
  sanitizeGitHubSyncConfig,
  listSavedGitHubProjectLinks,
  getSavedGitHubProjectLink,
  saveGitHubProjectLink,
  deleteGitHubProjectLink,
} from '../project';
import { TranslationItem, JsonLinkProject } from '@/types';

describe('project.ts', () => {
  describe('parseProjectFile', () => {
    it('parses valid .jsonlink project json', () => {
      const payload = {
        format: 'jsonlink',
        version: '1.0.0',
        name: 'test-app',
        updatedAt: '2026-01-01T00:00:00.000Z',
        languages: ['en', 'my'],
        items: [{ key: 'app.name', en: 'App', my: 'အက်ပ်' }],
      };

      const result = parseProjectFile(JSON.stringify(payload));
      expect(result.format).toBe('jsonlink');
      expect(result.name).toBe('test-app');
      expect(result.languages).toEqual(['en', 'my']);
      expect(result.items).toHaveLength(1);
    });

    it('throws error when format or items/languages are missing', () => {
      expect(() => parseProjectFile(JSON.stringify({}))).toThrow(
        'Invalid .jsonlink project file structure.'
      );
      expect(() =>
        parseProjectFile(JSON.stringify({ format: 'jsonlink', items: 'not-an-array' }))
      ).toThrow(/Invalid.*project/i);
    });

    it('throws when given completely non-JSON input', () => {
      expect(() => parseProjectFile('not json at all!!!')).toThrow(/JSON/i);
    });

    it('throws when items field is missing entirely', () => {
      const payload = { format: 'jsonlink', languages: ['en'] }; // no items
      expect(() => parseProjectFile(JSON.stringify(payload))).toThrow(/Invalid.*project/i);
    });

    it('parses project with optional fields absent (description, status)', () => {
      const payload = {
        format: 'jsonlink',
        languages: ['en'],
        items: [{ key: 'btn', en: 'OK' }], // no description, no status
      };
      const result = parseProjectFile(JSON.stringify(payload));
      expect(result.items[0].key).toBe('btn');
      expect(result.items[0].description).toBeUndefined();
    });
  });

  describe('localStorage draft persistence', () => {
    const mockStorage: Record<string, string> = {};

    beforeEach(() => {
      for (const key in mockStorage) {
        delete mockStorage[key];
      }

      vi.stubGlobal('localStorage', {
        getItem: vi.fn((key: string) => mockStorage[key] || null),
        setItem: vi.fn((key: string, val: string) => {
          mockStorage[key] = val;
        }),
        removeItem: vi.fn((key: string) => {
          delete mockStorage[key];
        }),
      });
    });

    it('saves draft to localStorage and loads it back', () => {
      const items: TranslationItem[] = [{ key: 'hello', en: 'Hello', my: 'မင်္ဂလာပါ' }];
      const languages = ['en', 'my'];

      saveLocalDraft('my-draft', items, languages);
      expect(localStorage.setItem).toHaveBeenCalled();

      const loaded = loadLocalDraft();
      expect(loaded).not.toBeNull();
      expect(loaded?.name).toBe('my-draft');
      expect(loaded?.items).toEqual(items);
      expect(loaded?.languages).toEqual(languages);
    });

    it('clears draft from localStorage', () => {
      saveLocalDraft('temp', [{ key: 'k', en: 'v' }], ['en']);
      clearLocalDraft();
      expect(localStorage.removeItem).toHaveBeenCalledWith('jsonlink_current_project');
      expect(localStorage.removeItem).toHaveBeenCalledWith('json-link-draft');
      expect(loadLocalDraft()).toBeNull();
    });

    it('returns null when localStorage has no draft', () => {
      const result = loadLocalDraft();
      expect(result).toBeNull();
    });

    it('saves and loads draft with empty items array', () => {
      saveLocalDraft('empty-project', [], ['en']);
      const loaded = loadLocalDraft();
      expect(loaded?.items).toEqual([]);
      expect(loaded?.languages).toEqual(['en']);
    });

    it('clears the stale localStorage blob when quota is exceeded', () => {
      mockStorage['jsonlink_current_project'] = JSON.stringify({
        format: 'jsonlink',
        version: '1.0.0',
        name: 'stale',
        updatedAt: '2026-01-01T00:00:00.000Z',
        languages: ['en'],
        items: [{ key: 'old', en: 'Old' }],
      });

      vi.stubGlobal('localStorage', {
        getItem: vi.fn((key: string) => mockStorage[key] || null),
        setItem: vi.fn(() => {
          throw new Error('QuotaExceededError');
        }),
        removeItem: vi.fn((key: string) => {
          delete mockStorage[key];
        }),
      });

      saveLocalDraft('fresh', [{ key: 'new', en: 'New' }], ['en']);
      expect(localStorage.removeItem).toHaveBeenCalledWith('jsonlink_current_project');
      expect(mockStorage['jsonlink_current_project']).toBeUndefined();
    });
  });

  describe('pickNewerDraft', () => {
    const older: JsonLinkProject = {
      format: 'jsonlink',
      version: '1.0.0',
      name: 'stale',
      updatedAt: '2026-01-01T00:00:00.000Z',
      languages: ['en'],
      items: [{ key: 'old', en: 'Old' }],
    };
    const newer: JsonLinkProject = {
      format: 'jsonlink',
      version: '1.0.0',
      name: 'fresh',
      updatedAt: '2026-01-02T00:00:00.000Z',
      languages: ['en'],
      items: [{ key: 'new', en: 'New' }],
    };

    it('prefers the draft with the later updatedAt', () => {
      expect(pickNewerDraft(older, newer)?.items[0].key).toBe('new');
      expect(pickNewerDraft(newer, older)?.items[0].key).toBe('new');
    });

    it('returns the non-null draft when the other is missing', () => {
      expect(pickNewerDraft(null, newer)?.name).toBe('fresh');
      expect(pickNewerDraft(older, null)?.name).toBe('stale');
      expect(pickNewerDraft(null, null)).toBeNull();
    });

    it('prefers the larger copy when timestamps match (IndexedDB quota fallback)', () => {
      const small: JsonLinkProject = { ...newer, items: [{ key: 'a', en: 'A' }] };
      const large: JsonLinkProject = {
        ...newer,
        items: [
          { key: 'a', en: 'A' },
          { key: 'b', en: 'B' },
        ],
      };
      expect(pickNewerDraft(small, large)?.items).toHaveLength(2);
    });
  });

  describe('encrypted .jsonlink file format', () => {
    const sampleItems: TranslationItem[] = [
      { key: 'auth.login', en: 'Log In', my: 'လော့ဂ်အင်' },
      { key: 'auth.logout', en: 'Log Out', my: 'ထွက်မည်' },
    ];
    const sampleLangs = ['en', 'my'];

    it('builds plain JSON when no password is provided', async () => {
      const content = await buildProjectFileContent('my-app', sampleItems, sampleLangs);
      expect(isProjectFileEncrypted(content)).toBe(false);
      const parsed = parseProjectFile(content);
      expect(parsed.items).toHaveLength(2);
      expect(parsed.name).toBe('my-app');
    });

    it('builds encrypted JSON when password is provided and fails parseProjectFile', async () => {
      const encryptedContent = await buildProjectFileContent('my-app', sampleItems, sampleLangs, 'secret123');
      expect(isProjectFileEncrypted(encryptedContent)).toBe(true);
      expect(() => parseProjectFile(encryptedContent)).toThrow('PROJECT_ENCRYPTED');

      // Verify no plaintext items leak in the file
      expect(encryptedContent).not.toContain('auth.login');
      expect(encryptedContent).not.toContain('လော့ဂ်အင်');
    });

    it('decrypts encrypted project file with correct password', async () => {
      const encryptedContent = await buildProjectFileContent('my-app', sampleItems, sampleLangs, 'secret123');
      const decrypted = await decryptProjectFile(encryptedContent, 'secret123');
      expect(decrypted.name).toBe('my-app');
      expect(decrypted.languages).toEqual(['en', 'my']);
      expect(decrypted.items).toHaveLength(2);
      expect(decrypted.items[0].en).toBe('Log In');
      expect(decrypted.items[0].my).toBe('လော့ဂ်အင်');
    });

    it('rejects decryption with incorrect password', async () => {
      const encryptedContent = await buildProjectFileContent('my-app', sampleItems, sampleLangs, 'secret123');
      await expect(decryptProjectFile(encryptedContent, 'wrong-password')).rejects.toThrow('INCORRECT_PASSWORD');
    });

    it('rejects decryption with empty password', async () => {
      const encryptedContent = await buildProjectFileContent('my-app', sampleItems, sampleLangs, 'secret123');
      await expect(decryptProjectFile(encryptedContent, '   ')).rejects.toThrow('PASSWORD_REQUIRED');
    });

    it('rejects decryption when ciphertext is corrupted/tampered', async () => {
      const encryptedContent = await buildProjectFileContent('my-app', sampleItems, sampleLangs, 'secret123');
      const parsed = JSON.parse(encryptedContent);
      parsed.ciphertext = parsed.ciphertext.slice(0, -4) + 'AAAA';
      await expect(decryptProjectFile(JSON.stringify(parsed), 'secret123')).rejects.toThrow('INCORRECT_PASSWORD');
    });
  });

  describe('Recent projects and async draft persistence', () => {
    const mockStorage: Record<string, string> = {};

    beforeEach(() => {
      for (const key in mockStorage) {
        delete mockStorage[key];
      }

      vi.stubGlobal('localStorage', {
        getItem: vi.fn((key: string) => mockStorage[key] || null),
        setItem: vi.fn((key: string, val: string) => {
          mockStorage[key] = val;
        }),
        removeItem: vi.fn((key: string) => {
          delete mockStorage[key];
        }),
      });
    });

    it('records recent projects and lists them', async () => {
      const proj: JsonLinkProject = {
        format: 'jsonlink',
        version: '1.0.0',
        name: 'test-app',
        updatedAt: '2026-09-20T10:00:00.000Z',
        languages: ['en', 'my'],
        items: [{ key: 'app.name', en: 'App', my: 'အက်ပ်' }],
      };

      await recordRecentProject(proj);
      const list = await listRecentProjects();
      expect(list.length).toBeGreaterThan(0);
      expect(list[0].name).toBe('test-app');
      expect(list[0].languages).toEqual(['en', 'my']);
      expect(list[0].itemCount).toBe(1);
    });

    it('deletes a recent project and clears all', async () => {
      const proj: JsonLinkProject = {
        format: 'jsonlink',
        version: '1.0.0',
        name: 'test-app-2',
        updatedAt: '2026-09-20T10:00:00.000Z',
        languages: ['en'],
        items: [{ key: 'title', en: 'Hello' }],
      };

      await recordRecentProject(proj);
      const list = await listRecentProjects();
      expect(list.some(p => p.name === 'test-app-2')).toBe(true);

      const targetId = list.find(p => p.name === 'test-app-2')?.id;
      if (targetId) {
        await deleteRecentProject(targetId);
        const afterDelete = await listRecentProjects();
        expect(afterDelete.some(p => p.id === targetId)).toBe(false);
      }

      await clearRecentProjects();
      const afterClear = await listRecentProjects();
      expect(afterClear).toHaveLength(0);
    });

    it('loads draft asynchronously with loadLocalDraftAsync', async () => {
      saveLocalDraft('async-draft', [{ key: 'hi', en: 'Hi' }], ['en']);
      const loaded = await loadLocalDraftAsync();
      expect(loaded).not.toBeNull();
      expect(loaded?.name).toBe('async-draft');
      expect(loaded?.items[0].key).toBe('hi');
    });
  });

  describe('per-project GitHub sync metadata & saved links', () => {
    beforeEach(() => {
      localStorage.removeItem('jsonlink_github_project_links');
    });

    it('sanitizes githubSync and strips unexpected sensitive fields like token', () => {
      const sanitized = sanitizeGitHubSyncConfig({
        repo: 'octocat/hello-world',
        branch: 'development',
        targetFolder: 'src/locales/',
        targetFormat: 'json-nested',
        token: 'ghp_secret_should_not_persist',
      });
      expect(sanitized).toEqual({
        repo: 'octocat/hello-world',
        branch: 'development',
        targetFolder: 'src/locales/',
        targetFormat: 'json-nested',
      });
      expect((sanitized as any).token).toBeUndefined();
      expect(sanitizeGitHubSyncConfig({ repo: '' })).toBeUndefined();
    });

    it('round-trips githubSync in plain and encrypted .jsonlink project files', async () => {
      const githubSync = {
        repo: 'pyaephyomaungdev/json-link',
        branch: 'development',
        targetFolder: 'locales/',
        targetFormat: 'arb' as const,
      };
      const items: TranslationItem[] = [{ key: 'hello', en: 'Hello' }];

      const plain = await buildProjectFileContent('mobile-app', items, ['en'], undefined, githubSync);
      const parsedPlain = parseProjectFile(plain);
      expect(parsedPlain.githubSync).toEqual(githubSync);

      const encrypted = await buildProjectFileContent('mobile-app', items, ['en'], 'pass123', githubSync);
      const parsedEncrypted = await decryptProjectFile(encrypted, 'pass123');
      expect(parsedEncrypted.githubSync).toEqual(githubSync);
    });

    it('saves, looks up, lists, and deletes per-project GitHub links', () => {
      saveGitHubProjectLink('Web App', {
        repo: 'acme/web',
        branch: 'main',
        targetFolder: 'src/i18n/',
        targetFormat: 'json-nested',
        lastSyncedAt: '2026-12-17T10:00:00.000Z',
      });
      saveGitHubProjectLink('Mobile App', {
        repo: 'acme/mobile',
        branch: 'develop',
        targetFolder: 'lib/l10n/',
        targetFormat: 'arb',
        lastSyncedAt: '2026-12-17T12:00:00.000Z',
      });

      expect(getSavedGitHubProjectLink('web app')?.repo).toBe('acme/web');
      const all = listSavedGitHubProjectLinks();
      expect(all.map(l => l.projectName)).toEqual(['Mobile App', 'Web App']);

      deleteGitHubProjectLink('Web App');
      expect(getSavedGitHubProjectLink('Web App')).toBeUndefined();
      expect(listSavedGitHubProjectLinks()).toHaveLength(1);
    });
  });
});
