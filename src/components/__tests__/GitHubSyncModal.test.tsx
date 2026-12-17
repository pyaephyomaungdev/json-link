// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { GitHubSyncModal } from '../GitHubSyncModal';
import { TranslationItem } from '@/types';
import * as githubLib from '@/lib/github';
import * as projectLib from '@/lib/project';

describe('GitHubSyncModal', () => {
  const mockItems: TranslationItem[] = [
    { key: 'app.title', en: 'JSON Link', my: 'ဂျေဆွန် လင့်ခ်' },
    { key: 'app.desc', en: 'Localization spreadsheet', my: 'ဘာသာပြန်စပရက်ရှီး' },
  ];
  const mockLanguages = ['en', 'my'];
  const mockOnClose = vi.fn();
  const mockOnImportTranslations = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders modal with title, security shield, and connection inputs when open', () => {
    render(
      <GitHubSyncModal
        isOpen={true}
        onClose={mockOnClose}
        items={mockItems}
        languages={mockLanguages}
        onImportTranslations={mockOnImportTranslations}
      />
    );

    expect(screen.getByText('GitHub Localization Sync & PR')).not.toBeNull();
    expect(screen.getByText('Locales-Only Lock')).not.toBeNull();
    expect(screen.getByText(/Strict Locales-Only Safety Guard/i)).not.toBeNull();
    expect(screen.getByPlaceholderText(/owner\/repo/i)).not.toBeNull();
    expect(screen.getByRole('button', { name: /Connect & Scan Locales/i })).not.toBeNull();
  });

  it('allows user to type GitHub token and repo input', () => {
    render(
      <GitHubSyncModal
        isOpen={true}
        onClose={mockOnClose}
        items={mockItems}
        languages={mockLanguages}
        onImportTranslations={mockOnImportTranslations}
      />
    );

    const repoInput = screen.getByPlaceholderText(/owner\/repo/i) as HTMLInputElement;
    fireEvent.change(repoInput, { target: { value: 'pyaephyomaungdev/json-link' } });
    expect(repoInput.value).toBe('pyaephyomaungdev/json-link');

    const tokenInput = screen.getByPlaceholderText(/ghp_xxxx/i) as HTMLInputElement;
    fireEvent.change(tokenInput, { target: { value: 'ghp_mocktoken123456789' } });
    expect(tokenInput.value).toBe('ghp_mocktoken123456789');
  });

  it('validates repository format before connecting', async () => {
    render(
      <GitHubSyncModal
        isOpen={true}
        onClose={mockOnClose}
        items={mockItems}
        languages={mockLanguages}
        onImportTranslations={mockOnImportTranslations}
      />
    );

    const tokenInput = screen.getByPlaceholderText(/ghp_xxxx/i);
    fireEvent.change(tokenInput, { target: { value: 'ghp_mocktoken123456789' } });

    const repoInput = screen.getByPlaceholderText(/owner\/repo/i);
    fireEvent.change(repoInput, { target: { value: 'invalid-repo-without-slash' } });

    const connectBtn = screen.getByRole('button', { name: /Connect & Scan Locales/i });
    fireEvent.click(connectBtn);

    const errorMsg = await screen.findByText(/Please enter a valid repository format/i);
    expect(errorMsg).not.toBeNull();
  });

  it('calls onClose when Close button is clicked', () => {
    render(
      <GitHubSyncModal
        isOpen={true}
        onClose={mockOnClose}
        items={mockItems}
        languages={mockLanguages}
        onImportTranslations={mockOnImportTranslations}
      />
    );

    const closeButtons = screen.getAllByRole('button', { name: /close/i });
    fireEvent.click(closeButtons[closeButtons.length - 1]);
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('signs in with GitHub OAuth popup and populates clickable repository picker', async () => {
    const oauthSpy = vi.spyOn(githubLib, 'openGitHubOAuthPopup').mockResolvedValue({
      token: 'gho_oauth_mock_token',
      scope: 'repo',
      user: { login: 'octocat', name: 'The Octocat' },
    });
    const reposSpy = vi.spyOn(githubLib, 'fetchUserRepositories').mockResolvedValue([
      {
        fullName: 'pyaephyomaungdev/json-link',
        owner: 'pyaephyomaungdev',
        name: 'json-link',
        defaultBranch: 'main',
        isPrivate: false,
        updatedAt: '2026-12-17T00:00:00Z',
      },
    ]);

    render(
      <GitHubSyncModal
        isOpen={true}
        onClose={mockOnClose}
        items={mockItems}
        languages={mockLanguages}
        onImportTranslations={mockOnImportTranslations}
      />
    );

    const oauthBtn = screen.getByRole('button', { name: /Continue with GitHub/i });
    fireEvent.click(oauthBtn);

    await waitFor(() => {
      expect(oauthSpy).toHaveBeenCalledWith('repo');
      expect(reposSpy).toHaveBeenCalledWith('gho_oauth_mock_token');
      expect(screen.getByText('@octocat')).not.toBeNull();
      expect(screen.getByText('Connected via GitHub OAuth')).not.toBeNull();
    });

    const repoPickerBtn = await screen.findByRole('button', {
      name: /pyaephyomaungdev\/json-link/i,
    });
    fireEvent.click(repoPickerBtn);

    const repoInput = screen.getByPlaceholderText(/owner\/repo/i) as HTMLInputElement;
    expect(repoInput.value).toBe('pyaephyomaungdev/json-link');
  });

  it('auto-restores per-project GitHub config and lets user switch or remove saved project connections', () => {
    projectLib.saveGitHubProjectLink('Mobile App', {
      repo: 'acme/mobile-l10n',
      branch: 'develop',
      targetFolder: 'lib/l10n/',
      targetFormat: 'arb',
      lastSyncedAt: '2026-12-17T12:00:00.000Z',
    });

    const onSaveProjectGitHubConfig = vi.fn();

    render(
      <GitHubSyncModal
        isOpen={true}
        onClose={mockOnClose}
        items={mockItems}
        languages={mockLanguages}
        onImportTranslations={mockOnImportTranslations}
        projectName="Web App"
        projectGitHubConfig={{
          repo: 'acme/web-app',
          branch: 'main',
          targetFolder: 'src/locales/',
          targetFormat: 'json-nested',
        }}
        onSaveProjectGitHubConfig={onSaveProjectGitHubConfig}
      />
    );

    const repoInput = screen.getByPlaceholderText(/owner\/repo/i) as HTMLInputElement;
    expect(repoInput.value).toBe('acme/web-app');

    // Saved connection appears and can be clicked to switch repo
    const savedConnBtn = screen.getByRole('button', { name: /acme\/mobile-l10n/i });
    fireEvent.click(savedConnBtn);
    expect(repoInput.value).toBe('acme/mobile-l10n');

    // Delete saved connection
    const removeBtn = screen.getByRole('button', {
      name: /Remove saved connection for Mobile App/i,
    });
    fireEvent.click(removeBtn);
    expect(projectLib.getSavedGitHubProjectLink('Mobile App')).toBeUndefined();
  });

  it('shows Pre-PR Changes Preview and filters by Approved keys in Push & Open PR tab', async () => {
    vi.spyOn(githubLib, 'fetchRepositoryInfo').mockResolvedValueOnce({
      defaultBranch: 'main',
      isPrivate: false,
      description: '',
    });
    vi.spyOn(githubLib, 'fetchRepositoryBranches').mockResolvedValueOnce([
      { name: 'main', commitSha: 'abc123', isDefault: true },
    ]);
    vi.spyOn(githubLib, 'discoverLocalesFiles').mockResolvedValueOnce([]);

    const mixedItems = [
      { key: 'approved.key', en: 'Approved', my: 'အတည်ပြုပြီး', status: 'approved' as const },
      { key: 'draft.key', en: 'Draft', my: 'မူကြမ်း', status: 'draft' as const },
    ];

    render(
      <GitHubSyncModal
        isOpen={true}
        onClose={mockOnClose}
        items={mixedItems}
        languages={mockLanguages}
        onImportTranslations={mockOnImportTranslations}
      />
    );

    const patInput = screen.getByPlaceholderText(/ghp_/i);
    fireEvent.change(patInput, { target: { value: 'ghp_test123456' } });

    const repoInput = screen.getByPlaceholderText(/owner\/repo/i);
    fireEvent.change(repoInput, { target: { value: 'acme/web' } });

    const connectBtn = screen.getByRole('button', { name: /Connect & Scan Locales/i });
    fireEvent.click(connectBtn);

    const pushTab = await screen.findByRole('button', { name: /3\. Push & Open PR/i });
    await waitFor(() => {
      expect((pushTab as HTMLButtonElement).disabled).toBe(false);
    });
    fireEvent.click(pushTab);

    expect(await screen.findByText('Pre-PR Changes Preview')).not.toBeNull();
    expect(screen.getByText(/2 exporting/i)).not.toBeNull();

    const approvedCheckbox = screen.getByRole('checkbox');
    fireEvent.click(approvedCheckbox);

    expect(screen.getByText(/1 exporting/i)).not.toBeNull();
  });

  it('warns when remote branch has newer commits after initial connect/pull', async () => {
    vi.spyOn(githubLib, 'fetchRepositoryInfo').mockResolvedValueOnce({
      defaultBranch: 'main',
      isPrivate: false,
      description: '',
    });
    const branchesSpy = vi
      .spyOn(githubLib, 'fetchRepositoryBranches')
      .mockResolvedValueOnce([{ name: 'main', commitSha: '1111111abcdef', isDefault: true }])
      .mockResolvedValueOnce([{ name: 'main', commitSha: '2222222fedcba', isDefault: true }]);
    vi.spyOn(githubLib, 'discoverLocalesFiles').mockResolvedValueOnce([]);

    render(
      <GitHubSyncModal
        isOpen={true}
        onClose={mockOnClose}
        items={mockItems}
        languages={mockLanguages}
        onImportTranslations={mockOnImportTranslations}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/ghp_/i), { target: { value: 'ghp_test123456' } });
    fireEvent.change(screen.getByPlaceholderText(/owner\/repo/i), { target: { value: 'acme/web' } });
    fireEvent.click(screen.getByRole('button', { name: /Connect & Scan Locales/i }));

    const pushTab = await screen.findByRole('button', { name: /3\. Push & Open PR/i });
    await waitFor(() => {
      expect((pushTab as HTMLButtonElement).disabled).toBe(false);
    });
    fireEvent.click(pushTab);

    await waitFor(() => {
      expect(branchesSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByText(/has newer commits since you pulled/i)).not.toBeNull();
    });
  });
});
