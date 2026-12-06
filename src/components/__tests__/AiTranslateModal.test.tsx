// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { AiTranslateModal } from '../AiTranslateModal';
import * as openrouterLib from '@/lib/openrouter';

vi.mock('@/lib/openrouter', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/openrouter')>();
  return {
    ...actual,
    testOpenRouterKey: vi.fn().mockResolvedValue({ valid: true }),
    translateBatchWithOpenRouter: vi.fn().mockResolvedValue({
      'auth.login': 'အကောင့်ဝင်ပါ',
    }),
    getStoredApiKey: vi.fn().mockResolvedValue(''),
    setStoredApiKey: vi.fn().mockResolvedValue(undefined),
    clearStoredApiKey: vi.fn().mockResolvedValue(undefined),
    isKeyRemembered: vi.fn(() => false),
    getStoredModel: vi.fn(() => 'google/gemini-2.5-flash'),
    setStoredModel: vi.fn(),
    fetchOpenRouterModels: vi.fn().mockResolvedValue([]),
  };
});

describe('AiTranslateModal', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  const mockItems = [
    { key: 'auth.login', en: 'Sign In', my: '' },
    { key: 'auth.logout', en: 'Sign Out', my: 'ထွက်ရန်' },
  ];

  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    items: mockItems,
    languages: ['en', 'my'],
    onApplyTranslations: vi.fn(),
  };

  it('renders modal with API key input and options', () => {
    render(<AiTranslateModal {...defaultProps} />);
    expect(screen.getByRole('heading', { name: 'AI Auto-Translate (OpenRouter)' })).not.toBeNull();
    expect(screen.getByPlaceholderText('sk-or-v1-...')).not.toBeNull();
    expect(screen.getByText('OpenRouter API Key')).not.toBeNull();
  });

  it('validates API key when Test button is clicked', async () => {
    render(<AiTranslateModal {...defaultProps} />);
    const keyInput = screen.getByPlaceholderText('sk-or-v1-...');
    fireEvent.change(keyInput, { target: { value: 'sk-or-v1-testkey123' } });

    const testBtn = screen.getByRole('button', { name: 'Test' });
    fireEvent.click(testBtn);

    await waitFor(() => {
      expect(openrouterLib.testOpenRouterKey).toHaveBeenCalledWith('sk-or-v1-testkey123');
      expect(screen.getByText(/Key verified/i)).not.toBeNull();
    });
  });

  it('translates missing keys and applies updated items', async () => {
    render(<AiTranslateModal {...defaultProps} />);
    const keyInput = screen.getByPlaceholderText('sk-or-v1-...');
    fireEvent.change(keyInput, { target: { value: 'sk-or-v1-validkey' } });

    const translateBtn = screen.getByRole('button', { name: /Translate 1 Key/i });
    expect((translateBtn as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(translateBtn);

    await waitFor(() => {
      expect(openrouterLib.translateBatchWithOpenRouter).toHaveBeenCalled();
      expect(defaultProps.onApplyTranslations).toHaveBeenCalled();
      expect(defaultProps.onClose).toHaveBeenCalled();
    });
  });

  it('closes modal when close button is clicked', () => {
    render(<AiTranslateModal {...defaultProps} />);
    const closeButtons = screen.getAllByRole('button', { name: /Close/i });
    fireEvent.click(closeButtons[0]);

    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('renders selected scope and translates only targetKeys when provided', () => {
    render(
      <AiTranslateModal
        {...defaultProps}
        targetKeys={['auth.login']}
      />
    );

    expect(screen.getByText(/Translating 1 selected keys into/i)).not.toBeNull();
    expect(screen.getByText(/1 keys selected/i)).not.toBeNull();
  });

  it('forwards description and glossary, and surfaces fatal API errors without closing modal', async () => {
    localStorage.setItem(
      'jsonlink_ai_glossary',
      JSON.stringify([{ id: 'g1', term: 'JSON Link', target: 'JSON Link', doNotTranslate: true }])
    );
    const translateMock = vi.mocked(openrouterLib.translateBatchWithOpenRouter);
    translateMock.mockRejectedValueOnce(new Error('401 Unauthorized: Invalid API key'));

    render(
      <AiTranslateModal
        {...defaultProps}
        items={[{ key: 'auth.login', en: 'Sign In', my: '', description: 'Login CTA' }]}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('sk-or-v1-...'), {
      target: { value: 'sk-or-v1-badkey' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Translate 1 Key/i }));

    await waitFor(() => {
      expect(screen.getByText(/401 Unauthorized/i)).not.toBeNull();
    });
    expect(translateMock).toHaveBeenCalledTimes(1);
    expect(translateMock.mock.calls[0][0].items[0].description).toBe('Login CTA');
    expect(translateMock.mock.calls[0][0].glossary).toHaveLength(1);
    expect(defaultProps.onClose).not.toHaveBeenCalled();
  });
});
