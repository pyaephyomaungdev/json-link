import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  POPULAR_MODELS,
  getLanguageDisplayName,
  getStoredApiKey,
  setStoredApiKey,
  isKeyRemembered,
  clearStoredApiKey,
  getStoredModel,
  setStoredModel,
  getCachedOpenRouterModels,
  testOpenRouterKey,
  translateBatchWithOpenRouter,
  parseAiJsonResponse,
  resolveAiEndpoint,
} from '../openrouter';

describe('openrouter.ts', () => {
  const mockLocalStorage: Record<string, string> = {};
  const mockSessionStorage: Record<string, string> = {};

  beforeEach(() => {
    for (const k in mockLocalStorage) delete mockLocalStorage[k];
    for (const k in mockSessionStorage) delete mockSessionStorage[k];

    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key: string) => mockLocalStorage[key] || null),
      setItem: vi.fn((key: string, val: string) => {
        mockLocalStorage[key] = val;
      }),
      removeItem: vi.fn((key: string) => {
        delete mockLocalStorage[key];
      }),
    });

    vi.stubGlobal('sessionStorage', {
      getItem: vi.fn((key: string) => mockSessionStorage[key] || null),
      setItem: vi.fn((key: string, val: string) => {
        mockSessionStorage[key] = val;
      }),
      removeItem: vi.fn((key: string) => {
        delete mockSessionStorage[key];
      }),
    });
  });

  it('includes popular models with Gemini, DeepSeek, GPT-4o-mini', () => {
    expect(POPULAR_MODELS.length).toBeGreaterThan(3);
    const ids = POPULAR_MODELS.map(m => m.id);
    expect(ids).toContain('google/gemini-2.5-flash');
    expect(ids).toContain('deepseek/deepseek-chat');
    expect(ids).toContain('openai/gpt-4o-mini');
  });

  describe('getLanguageDisplayName', () => {
    it('returns natural language display names', () => {
      expect(getLanguageDisplayName('en')).toBe('English');
      expect(getLanguageDisplayName('my')).toBe('Myanmar (Burmese Unicode)');
      expect(getLanguageDisplayName('ja')).toBe('Japanese');
      expect(getLanguageDisplayName('xyz')).toBe('XYZ');
    });
  });

  describe('API key and Model storage', () => {
    it('saves in sessionStorage only by default (remember = false)', async () => {
      expect(await getStoredApiKey()).toBe('');
      await setStoredApiKey('sk-or-v1-session-key', false);

      expect(isKeyRemembered()).toBe(false);
      expect(await getStoredApiKey()).toBe('sk-or-v1-session-key');
      expect(mockSessionStorage['jsonlink_openrouter_api_key_session']).toBeDefined();
      expect(mockSessionStorage['jsonlink_openrouter_api_key_session']).not.toContain('sk-or-v1-session-key');
      expect(mockLocalStorage['jsonlink_openrouter_api_key_enc']).toBeUndefined();
    });

    it('encrypts in localStorage when remember = true', async () => {
      await setStoredApiKey('sk-or-v1-secret', true);
      expect(isKeyRemembered()).toBe(true);
      expect(mockLocalStorage['jsonlink_openrouter_remember_key']).toBe('true');

      // Check that localStorage does NOT contain the raw plain-text key
      const storedEnc = mockLocalStorage['jsonlink_openrouter_api_key_enc'];
      expect(storedEnc).toBeDefined();
      expect(storedEnc).not.toContain('sk-or-v1-secret');

      // Clear session storage to simulate reopening browser
      delete mockSessionStorage['jsonlink_openrouter_api_key_session'];

      // Successfully decrypts back
      const retrieved = await getStoredApiKey();
      expect(retrieved).toBe('sk-or-v1-secret');
    });

    it('clears stored API key completely', async () => {
      await setStoredApiKey('sk-or-v1-temp', true);
      clearStoredApiKey();

      expect(isKeyRemembered()).toBe(false);
      expect(await getStoredApiKey()).toBe('');
      expect(mockSessionStorage['jsonlink_openrouter_api_key_session']).toBeUndefined();
      expect(mockLocalStorage['jsonlink_openrouter_api_key_enc']).toBeUndefined();
    });

    it('persists and retrieves selected model', () => {
      expect(getStoredModel()).toBe('google/gemini-2.5-flash');
      setStoredModel('deepseek/deepseek-chat');
      expect(getStoredModel()).toBe('deepseek/deepseek-chat');
    });

    it('returns popular models when cache is empty', () => {
      const models = getCachedOpenRouterModels();
      expect(models).toEqual(POPULAR_MODELS);
    });
  });

  describe('validation and error handling', () => {
    it('returns error when testing empty API key', async () => {
      const res = await testOpenRouterKey('');
      expect(res.valid).toBe(false);
      expect(res.error).toBe('API key cannot be empty.');
    });

    it('throws error when translating without API key', async () => {
      await expect(
        translateBatchWithOpenRouter({
          apiKey: '',
          model: 'google/gemini-2.5-flash',
          sourceLang: 'en',
          targetLang: 'my',
          items: [{ key: 'hello', sourceText: 'Hello' }],
        })
      ).rejects.toThrow('Please provide an OpenRouter API key.');
    });

    it('returns empty object when items list is empty', async () => {
      const res = await translateBatchWithOpenRouter({
        apiKey: 'sk-mock-key',
        model: 'google/gemini-2.5-flash',
        sourceLang: 'en',
        targetLang: 'my',
        items: [],
      });
      expect(res).toEqual({});
    });

    it('chunks translation requests when items exceed BATCH_CHUNK_SIZE', async () => {
      let callCount = 0;
      vi.stubGlobal('fetch', vi.fn(async (_url, opts) => {
        callCount++;
        const parsedBody = JSON.parse(opts.body);
        const userContent = JSON.parse(parsedBody.messages[1].content);
        const returnedStrings: Record<string, string> = {};
        for (const k of Object.keys(userContent.strings)) {
          returnedStrings[k] = `translated_${k}`;
        }
        return {
          ok: true,
          json: async () => ({
            choices: [{ message: { content: JSON.stringify(returnedStrings) } }],
          }),
        };
      }));

      // Generate 35 items (> BATCH_CHUNK_SIZE of 25)
      const items = Array.from({ length: 35 }, (_, i) => ({
        key: `key_${i}`,
        sourceText: `Source ${i}`,
      }));

      const res = await translateBatchWithOpenRouter({
        apiKey: 'sk-or-valid-key',
        model: 'google/gemini-2.5-flash',
        sourceLang: 'en',
        targetLang: 'my',
        items,
      });

      // 35 items with chunk size 25 should require 2 fetch calls
      expect(callCount).toBe(2);
      expect(Object.keys(res).length).toBe(35);
      expect(res['key_0']).toBe('translated_key_0');
      expect(res['key_34']).toBe('translated_key_34');
    });
  });

  describe('parseAiJsonResponse resilience & recovery', () => {
    it('parses valid JSON directly', () => {
      const input = '{"welcome": "ยินดีต้อนรับ", "save": "บันทึก"}';
      const res = parseAiJsonResponse(input);
      expect(res).toEqual({ welcome: 'ยินดีต้อนรับ', save: 'บันทึก' });
    });

    it('strips markdown code blocks', () => {
      const input = '```json\n{"app": "แอปพลิเคชัน"}\n```';
      const res = parseAiJsonResponse(input);
      expect(res).toEqual({ app: 'แอปพลิเคชัน' });
    });

    it('recovers from truncated JSON cut off mid-string (the exact user reported error case)', () => {
      const truncated = '{"enterCodeTip":"เคล็ดลับ: รหัสอาจใช้เวลาสักครู่ในการ';
      const res = parseAiJsonResponse(truncated, ['enterCodeTip']);
      expect(res.enterCodeTip).toBe('เคล็ดลับ: รหัสอาจใช้เวลาสักครู่ในการ');
    });

    it('recovers completed keys when a subsequent key is truncated', () => {
      const truncated = '{"btn_save": "บันทึก", "enterCodeTip":"เคล็ดลับ: รหัสอาจ';
      const res = parseAiJsonResponse(truncated, ['btn_save', 'enterCodeTip']);
      expect(res.btn_save).toBe('บันทึก');
      expect(res.enterCodeTip).toBe('เคล็ดลับ: รหัสอาจ');
    });

    it('unpacks objects nested under "strings" key', () => {
      const nested = '{"strings": {"ok": "ตกลง", "cancel": "ยกเลิก"}}';
      const res = parseAiJsonResponse(nested);
      expect(res).toEqual({ ok: 'ตกลง', cancel: 'ยกเลิก' });
    });
  });

  describe('glossary formatting in translateBatchWithOpenRouter', () => {
    it('formats GlossaryEntry[] using formatGlossaryForPrompt instead of [object Object]', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify({ 'app.title': 'JSON Link မှ ကြိုဆိုပါတယ်' }) } }],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      await translateBatchWithOpenRouter({
        apiKey: 'sk-or-v1-test',
        model: 'google/gemini-2.5-flash',
        sourceLang: 'en',
        targetLang: 'my',
        items: [{ key: 'app.title', sourceText: 'Welcome to JSON Link', description: 'Main header' }],
        glossary: [
          { id: '1', term: 'JSON Link', target: 'JSON Link', doNotTranslate: true },
        ],
      });

      const body = JSON.parse(fetchMock.mock.calls[0][1].body);
      const systemPrompt = body.messages[0].content;
      const userPrompt = JSON.parse(body.messages[1].content);
      expect(systemPrompt).toContain('STRICT GLOSSARY ENFORCEMENT');
      expect(systemPrompt).toContain('JSON Link');
      expect(systemPrompt).not.toContain('[object Object]');
      expect(userPrompt.contextNotes['app.title']).toBe('Main header');
    });
  });

  describe('multi-provider AI endpoints', () => {
    it('resolves endpoints for openrouter, gemini, ollama, and custom providers', () => {
      expect(resolveAiEndpoint('openrouter')).toBe('https://openrouter.ai/api/v1/chat/completions');
      expect(resolveAiEndpoint('gemini')).toBe('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
      expect(resolveAiEndpoint('ollama')).toBe('http://localhost:11434/v1/chat/completions');
      expect(resolveAiEndpoint('custom', 'https://my-llm.internal/v1/')).toBe('https://my-llm.internal/v1/chat/completions');
      expect(() => resolveAiEndpoint('custom', 'ftp://invalid.example')).toThrow(/http:\/\/ or https:\/\//i);
    });

    it('supports local Ollama without requiring an API key or Authorization header', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify({ hello: 'မင်္ဂလာပါ' }) } }],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await translateBatchWithOpenRouter(
        {
          apiKey: '',
          model: 'llama3.2',
          sourceLang: 'en',
          targetLang: 'my',
          items: [{ key: 'hello', sourceText: 'Hello' }],
        },
        { provider: 'ollama', baseUrl: 'http://localhost:11434/v1' }
      );

      expect(res.hello).toBe('မင်္ဂလာပါ');
      expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:11434/v1/chat/completions');
      expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
    });
  });
});
