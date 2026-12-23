// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import * as Y from 'yjs';
import {
  generateCollabRoomId,
  normalizeCollabRoomId,
  generateRandomPeerProfile,
  extractItemsFromYDoc,
  applyLocalChangeToYDoc,
  syncYArray,
  applyProjectNameToYDoc,
  extractProjectNameFromYDoc,
  getPeerInitials,
  getNextAvailablePeerColor,
  COLLAB_PALETTE,
  parseSignalingUrls,
} from '../collaboration';
import { TranslationItem } from '@/types';

describe('collaboration module', () => {
  it('generates a 3-4-3 segmented random room ID (e.g. yfq-khjt-efn)', () => {
    const id1 = generateCollabRoomId();
    const id2 = generateCollabRoomId();
    expect(id1).toMatch(/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
    expect(id2).toMatch(/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
    expect(id1).not.toBe(id2);
  });

  it('normalizes room IDs to canonical formats regardless of dashes or spaces', () => {
    expect(normalizeCollabRoomId('yfq-khjt-efn')).toBe('yfq-khjt-efn');
    expect(normalizeCollabRoomId('yfqkhjtefn')).toBe('yfq-khjt-efn');
    expect(normalizeCollabRoomId('yfq khjt efn')).toBe('yfq-khjt-efn');
    expect(normalizeCollabRoomId('  YFQ-KHJT-EFN  ')).toBe('yfq-khjt-efn');
    expect(normalizeCollabRoomId('8swaabm6')).toBe('8swaabm6');
  });

  it('generates a random peer profile with name and color', () => {
    const profile = generateRandomPeerProfile();
    expect(profile.name).toMatch(/^[A-Za-z]+-\d{2}$/);
    expect(profile.color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('applies local changes to YDoc and extracts them cleanly', () => {
    const ydoc = new Y.Doc();
    const items: TranslationItem[] = [
      { key: 'app.title', en: 'Hello World', my: 'မင်္ဂလာပါ' },
      { key: 'app.submit', en: 'Submit', my: 'တင်သွင်းပါ' },
    ];
    const languages = ['en', 'my'];

    applyLocalChangeToYDoc(ydoc, items, languages);

    const extracted = extractItemsFromYDoc(ydoc);
    expect(extracted.languages).toEqual(['en', 'my']);
    expect(extracted.items).toHaveLength(2);
    expect(extracted.items[0].key).toBe('app.title');
    expect(extracted.items[0].en).toBe('Hello World');
    expect(extracted.items[0].my).toBe('မင်္ဂလာပါ');
    expect(extracted.items[1].key).toBe('app.submit');
  });

  it('round-trips namespace through Yjs extractItemsFromYDoc', () => {
    const ydoc = new Y.Doc();
    const items: TranslationItem[] = [
      { key: 'auth.login', namespace: 'auth', en: 'Log in', my: 'ဝင်မည်' },
    ];
    applyLocalChangeToYDoc(ydoc, items, ['en', 'my']);

    const extracted = extractItemsFromYDoc(ydoc);
    expect(extracted.items[0].namespace).toBe('auth');
    expect(extracted.items[0].en).toBe('Log in');
  });

  it('synchronizes updates across two YDocs (simulating peer synchronization)', () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();

    const itemsA: TranslationItem[] = [
      { key: 'auth.login', en: 'Login', my: 'ဝင်ရောက်ပါ' },
    ];
    applyLocalChangeToYDoc(docA, itemsA, ['en', 'my']);

    // Exchange state vector between Doc A and Doc B (simulating WebRTC DataChannel sync)
    const updateA = Y.encodeStateAsUpdate(docA);
    Y.applyUpdate(docB, updateA);

    const extractedB = extractItemsFromYDoc(docB);
    expect(extractedB.items).toHaveLength(1);
    expect(extractedB.items[0].en).toBe('Login');

    // Peer B edits a different field (Japanese translation)
    const itemsB: TranslationItem[] = [
      { key: 'auth.login', en: 'Login', my: 'ဝင်ရောက်ပါ', ja: 'ログイン' },
    ];
    applyLocalChangeToYDoc(docB, itemsB, ['en', 'my', 'ja']);

    // Sync B back to A
    const updateB = Y.encodeStateAsUpdate(docB);
    Y.applyUpdate(docA, updateB);

    const extractedA = extractItemsFromYDoc(docA);
    expect(extractedA.languages).toContain('ja');
    expect(extractedA.items[0].ja).toBe('ログイン');
  });

  describe('concurrent edits', () => {
    const languages = ['en', 'my', 'th'];
    const start: TranslationItem[] = [
      { key: 'a', en: 'A', my: '', th: '' },
      { key: 'b', en: 'B', my: '', th: '' },
    ];
    const setup = () => {
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      applyLocalChangeToYDoc(docA, start, languages);
      Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));
      const exchange = () => {
        const [a, b] = [Y.encodeStateAsUpdate(docA), Y.encodeStateAsUpdate(docB)];
        Y.applyUpdate(docA, b);
        Y.applyUpdate(docB, a);
        const result = extractItemsFromYDoc(docA);
        expect(extractItemsFromYDoc(docB)).toEqual(result);
        return result;
      };
      return { docA, docB, exchange };
    };

    it('keeps both edits when peers change different languages of one row', () => {
      const { docA, docB, exchange } = setup();
      applyLocalChangeToYDoc(docA, [{ ...start[0], my: 'from A' }, start[1]], languages);
      applyLocalChangeToYDoc(docB, [{ ...start[0], th: 'from B' }, start[1]], languages);
      expect(exchange().items[0]).toMatchObject({ en: 'A', my: 'from A', th: 'from B' });
    });

    it('does not revert a remote edit that the local state has not rendered yet', () => {
      const { docA, docB, exchange } = setup();
      applyLocalChangeToYDoc(docB, [{ ...start[0], my: 'remote' }, { key: 'c', en: 'C' }, start[1]], languages);
      exchange();
      // A still edits the state it had before B's update arrived.
      const next = [{ ...start[0], th: 'local' }];
      applyLocalChangeToYDoc(docA, next, languages, 'local', { items: start, languages });
      const { items } = exchange();
      expect(items.map(i => i.key)).toEqual(['a', 'c']);
      expect(items[0]).toMatchObject({ my: 'remote', th: 'local' });
    });

    it('shows a key once when both peers add it', () => {
      const { docA, docB, exchange } = setup();
      applyLocalChangeToYDoc(docA, [...start, { key: 'n', en: 'N' }], languages);
      applyLocalChangeToYDoc(docB, [...start, { key: 'n', my: 'နံ' }], languages);
      const { items } = exchange();
      expect(items.filter(i => i.key === 'n')).toEqual([
        { key: 'n', description: '', en: 'N', my: 'နံ', th: '' },
      ]);
    });
  });

  it('round-trips maxLength and contextUrl and clears removed values', () => {
    const doc = new Y.Doc();
    const row = { key: 'k', en: 'Hi', maxLength: 10, contextUrl: 'https://example.com/f' };
    applyLocalChangeToYDoc(doc, [row], ['en']);
    expect(extractItemsFromYDoc(doc).items[0]).toEqual({ ...row, description: '' });

    const next = [{ key: 'k', en: '' }];
    applyLocalChangeToYDoc(doc, next, ['en'], 'local', { items: [row], languages: ['en'] });
    expect(extractItemsFromYDoc(doc).items[0]).toEqual({ key: 'k', description: '', en: '' });
  });

  it('correctly handles row deletion synchronization', () => {
    const ydoc = new Y.Doc();
    const items: TranslationItem[] = [
      { key: 'btn.save', en: 'Save' },
      { key: 'btn.cancel', en: 'Cancel' },
    ];
    applyLocalChangeToYDoc(ydoc, items, ['en']);
    expect(extractItemsFromYDoc(ydoc).items).toHaveLength(2);

    // Delete 'btn.cancel'
    applyLocalChangeToYDoc(ydoc, [{ key: 'btn.save', en: 'Save' }], ['en']);
    const afterDelete = extractItemsFromYDoc(ydoc);
    expect(afterDelete.items).toHaveLength(1);
    expect(afterDelete.items[0].key).toBe('btn.save');
  });

  it('computes peer initials correctly', () => {
    expect(getPeerInitials('Hawk-30')).toBe('HA');
    expect(getPeerInitials('Alex Rivera')).toBe('AR');
    expect(getPeerInitials('Fox')).toBe('FO');
    expect(getPeerInitials('')).toBe('??');
  });

  it('synchronizes row review status updates across YDocs', () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();

    const itemsA: TranslationItem[] = [
      { key: 'auth.login', en: 'Login', status: 'draft' },
    ];
    applyLocalChangeToYDoc(docA, itemsA, ['en']);

    const updateA = Y.encodeStateAsUpdate(docA);
    Y.applyUpdate(docB, updateA);

    expect(extractItemsFromYDoc(docB).items[0].status).toBe('draft');

    // Peer B approves row status
    const itemsB: TranslationItem[] = [
      { key: 'auth.login', en: 'Login', status: 'approved' },
    ];
    applyLocalChangeToYDoc(docB, itemsB, ['en']);

    const updateB = Y.encodeStateAsUpdate(docB);
    Y.applyUpdate(docA, updateB);

    expect(extractItemsFromYDoc(docA).items[0].status).toBe('approved');
  });

  it('guarantees unique colors for up to 9 peers in the same room', () => {
    expect(COLLAB_PALETTE.length).toBeGreaterThanOrEqual(9);
    
    // Simulate 9 peers joining sequentially and taking unique colors
    const allocatedColors: string[] = [];
    for (let i = 0; i < 9; i++) {
      const color = getNextAvailablePeerColor(allocatedColors);
      expect(allocatedColors).not.toContain(color);
      allocatedColors.push(color);
    }

    // Check all 9 colors are strictly unique
    const uniqueSet = new Set(allocatedColors);
    expect(uniqueSet.size).toBe(9);
  });

  it('generates random peer profile with collision avoidance if used colors provided', () => {
    const taken = [COLLAB_PALETTE[0], COLLAB_PALETTE[1]];
    const profile = generateRandomPeerProfile(taken);
    expect(taken).not.toContain(profile.color);
    expect(COLLAB_PALETTE).toContain(profile.color);
  });

  it('synchronizes project name metadata across YDocs', () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();

    applyProjectNameToYDoc(docA, 'fintech-mobile-app');
    expect(extractProjectNameFromYDoc(docA)).toBe('fintech-mobile-app');

    // Sync Doc A to Doc B
    const updateA = Y.encodeStateAsUpdate(docA);
    Y.applyUpdate(docB, updateA);
    expect(extractProjectNameFromYDoc(docB)).toBe('fintech-mobile-app');

    // Peer B updates project name
    applyProjectNameToYDoc(docB, 'fintech-v2');
    const updateB = Y.encodeStateAsUpdate(docB);
    Y.applyUpdate(docA, updateB);
    expect(extractProjectNameFromYDoc(docA)).toBe('fintech-v2');
  });

  it('builds effective ICE servers with custom TURN relays', async () => {
    const { buildEffectiveIceServers, saveStoredTurnServers, getStoredTurnServers } = await import('../collaboration');
    
    saveStoredTurnServers([
      { url: 'turn:turn.mycompany.com:3478', username: 'dev', credential: 'secret-pass' },
    ]);

    const stored = getStoredTurnServers();
    expect(stored).toHaveLength(1);
    expect(stored[0].url).toBe('turn:turn.mycompany.com:3478');

    const effective = buildEffectiveIceServers();
    expect(effective.some(s => s.urls === 'turn:turn.mycompany.com:3478')).toBe(true);

    // Clean up
    saveStoredTurnServers([]);
    expect(getStoredTurnServers()).toHaveLength(0);
  });

  it('parses configured signaling servers and drops anything that is not a WebSocket URL', () => {
    expect(parseSignalingUrls(undefined)).toEqual([]);
    expect(parseSignalingUrls(' wss://a.dev , https://b.dev,,ws://localhost:1 ')).toEqual([
      'wss://a.dev',
      'ws://localhost:1',
    ]);
  });

  describe('syncYArray', () => {
    it('performs targeted positional updates without clearing identical elements', () => {
      const doc = new Y.Doc();
      const arr = doc.getArray<string>('test-keys');
      arr.push(['key1', 'key2', 'key3']);

      // Observe operations
      let deletedCount = 0;
      let insertedCount = 0;
      arr.observe((event) => {
        for (const d of event.changes.delta) {
          if (d.delete) deletedCount += d.delete;
          if (d.insert) insertedCount += (d.insert as any[]).length;
        }
      });

      // Append one key
      syncYArray(arr, ['key1', 'key2', 'key3', 'key4']);
      expect(arr.toArray()).toEqual(['key1', 'key2', 'key3', 'key4']);
      expect(deletedCount).toBe(0); // Did not delete existing keys!
      expect(insertedCount).toBe(1);

      // Insert middle key
      deletedCount = 0;
      insertedCount = 0;
      syncYArray(arr, ['key1', 'key2', 'key2.5', 'key3', 'key4']);
      expect(arr.toArray()).toEqual(['key1', 'key2', 'key2.5', 'key3', 'key4']);
      expect(deletedCount).toBe(0);
      expect(insertedCount).toBe(1);

      // Delete one key
      deletedCount = 0;
      insertedCount = 0;
      syncYArray(arr, ['key1', 'key2', 'key3', 'key4']);
      expect(arr.toArray()).toEqual(['key1', 'key2', 'key3', 'key4']);
      expect(deletedCount).toBe(1);
      expect(insertedCount).toBe(0);

      // Identical array is no-op
      deletedCount = 0;
      insertedCount = 0;
      syncYArray(arr, ['key1', 'key2', 'key3', 'key4']);
      expect(deletedCount).toBe(0);
      expect(insertedCount).toBe(0);
    });
  });
});


