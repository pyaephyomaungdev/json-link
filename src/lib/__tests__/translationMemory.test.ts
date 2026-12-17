// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  calculateSimilarity,
  upsertMemoryEntry,
  upsertMemoryEntries,
  seedMemoryFromItems,
  findExactMemoryMatch,
  findFuzzyMemoryMatches,
  clearTranslationMemory,
  autoFillMissingFromMemory,
} from '../translationMemory';
import { TranslationItem } from '@/types';

describe('translationMemory.ts', () => {
  beforeEach(() => {
    clearTranslationMemory();
  });

  it('calculates string similarity accurately', () => {
    expect(calculateSimilarity('Save', 'Save')).toBe(1.0);
    expect(calculateSimilarity('Save', 'save')).toBe(1.0);
    expect(calculateSimilarity('Save Changes', 'Save Change')).toBeGreaterThan(0.85);
    expect(calculateSimilarity('Cancel', 'Confirm')).toBeLessThan(0.4);
  });

  it('upserts and retrieves exact memory matches', () => {
    upsertMemoryEntry('Save', 'en', 'my', 'သိမ်းဆည်းပါ');
    upsertMemoryEntry('Save', 'en', 'ja', '保存');

    const exactMy = findExactMemoryMatch('Save', 'en', 'my');
    expect(exactMy).toBe('သိမ်းဆည်းပါ');

    const exactJa = findExactMemoryMatch('save', 'en', 'ja');
    expect(exactJa).toBe('保存');

    const nonExistent = findExactMemoryMatch('Unknown word', 'en', 'my');
    expect(nonExistent).toBeNull();
  });

  it('finds fuzzy memory matches above threshold', () => {
    upsertMemoryEntry('Save your changes', 'en', 'my', 'အပြောင်းအလဲများကို သိမ်းပါ');
    upsertMemoryEntry('Delete this file', 'en', 'my', 'ဖိုင်ကို ဖျက်ပါ');

    const matches = findFuzzyMemoryMatches('Save your change', 'en', 'my', 0.8);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0].translation).toBe('အပြောင်းအလဲများကို သိမ်းပါ');
    expect(matches[0].similarity).toBeGreaterThan(0.85);
  });

  it('seeds memory from current project items', () => {
    const items: TranslationItem[] = [
      { key: 'btn.ok', en: 'OK', my: 'ကောင်းပြီ' },
      { key: 'btn.cancel', en: 'Cancel', my: 'ပယ်ဖျက်မည်' },
    ];

    const added = seedMemoryFromItems(items, 'en');
    expect(added).toBe(2);

    const match = findExactMemoryMatch('OK', 'en', 'my');
    expect(match).toBe('ကောင်းပြီ');
  });

  it('hydrates and clears translation memory cleanly', async () => {
    upsertMemoryEntry('Welcome', 'en', 'my', 'ကြိုဆိုပါတယ်');
    expect(findExactMemoryMatch('Welcome', 'en', 'my')).toBe('ကြိုဆိုပါတယ်');

    clearTranslationMemory();
    expect(findExactMemoryMatch('Welcome', 'en', 'my')).toBeNull();
  });

  it('batches multiple entries in a single upsertMemoryEntries call', () => {
    upsertMemoryEntries([
      { sourceText: 'Hello', sourceLang: 'en', targetLang: 'my', targetText: 'မင်္ဂလာပါ' },
      { sourceText: 'Hello', sourceLang: 'en', targetLang: 'ja', targetText: 'こんにちは' },
      { sourceText: 'Bye', sourceLang: 'en', targetLang: 'my', targetText: 'တာ့တာ' },
    ]);
    expect(findExactMemoryMatch('Hello', 'en', 'my')).toBe('မင်္ဂလာပါ');
    expect(findExactMemoryMatch('Hello', 'en', 'ja')).toBe('こんにちは');
    expect(findExactMemoryMatch('Bye', 'en', 'my')).toBe('တာ့တာ');
  });

  it('auto-fills missing target translations from TM without overwriting existing values', () => {
    upsertMemoryEntries([
      { sourceText: 'Save', sourceLang: 'en', targetLang: 'my', targetText: 'သိမ်းမည်' },
      { sourceText: 'Cancel', sourceLang: 'en', targetLang: 'my', targetText: 'ပယ်ဖျက်မည်' },
    ]);

    const items: TranslationItem[] = [
      { key: 'btn.save', en: 'Save', my: '' },
      { key: 'btn.cancel', en: 'Cancel', my: 'မလုပ်တော့ပါ' }, // already translated
    ];

    const { updatedItems, filledCount } = autoFillMissingFromMemory(items, ['en', 'my'], 'en');
    expect(filledCount).toBe(1);
    expect(updatedItems[0].my).toBe('သိမ်းမည်');
    expect(updatedItems[1].my).toBe('မလုပ်တော့ပါ');
  });
});

