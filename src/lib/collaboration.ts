import * as Y from 'yjs';
import { WebrtcProvider } from 'y-webrtc';
import { TranslationItem } from '@/types';
import {
  TurnServerConfig,
  getEffectiveSignalingServers,
  buildEffectiveIceServers,
  normalizeCollabRoomId,
} from './collabMeta';

export * from './collabMeta';

export interface CollabSession {
  roomId: string;
  ydoc: Y.Doc;
  provider: WebrtcProvider;
  yTranslations: Y.Map<any>;
  yKeys: Y.Array<string>;
  yLanguages: Y.Array<string>;
  yMeta: Y.Map<any>;
  destroy: () => void;
  isEstablished?: boolean;
}

/** Compacts a collaborative Yjs document state and triggers GC cleanup */
export function compactCollabSession(session: CollabSession): Uint8Array {
  session.ydoc.gc = true;
  return Y.encodeStateAsUpdate(session.ydoc);
}

// Internal registry of active collaboration sessions to avoid duplicate WebrtcProvider errors
const activeSessions = new Map<string, CollabSession>();

/**
 * Returns an existing active session for a given room, if open
 */
export function getActiveCollabSession(roomId: string): CollabSession | undefined {
  const cleanRoomId = normalizeCollabRoomId(roomId);
  const roomName = `jsonlink-collab-${cleanRoomId}`;
  return activeSessions.get(roomName);
}

/**
 * Initializes a peer-to-peer WebRTC collaboration session
 */
export function initCollabSession(
  roomId: string,
  options?: {
    password?: string | null;
    signalingServers?: string[];
    iceServers?: RTCIceServer[];
    turnServers?: TurnServerConfig[];
    initialItems?: TranslationItem[];
    initialLanguages?: string[];
    initialProjectName?: string;
    isInitiator?: boolean;
    onAuthError?: (errorMessage: string) => void;
  }
): CollabSession {
  const cleanRoomId = normalizeCollabRoomId(roomId);
  const roomName = `jsonlink-collab-${cleanRoomId}`;

  // If a session for this exact room is already active, reuse it to prevent "already exists" error
  const existing = activeSessions.get(roomName);
  if (existing) {
    if (!existing.ydoc.isDestroyed) {
      return existing;
    }
    try {
      existing.destroy();
    } catch {
      // Safe disposal
    }
    activeSessions.delete(roomName);
  }

  const ydoc = new Y.Doc();
  const signaling = getEffectiveSignalingServers(options?.signalingServers);
  const cleanPassword = options?.password ? options.password.trim() : null;
  const effectiveIceServers = options?.iceServers || buildEffectiveIceServers(options?.turnServers);

  const provider = new WebrtcProvider(roomName, ydoc, {
    signaling,
    password: cleanPassword || undefined,
    peerOpts: {
      config: {
        iceServers: effectiveIceServers,
      },
    },
  });

  const isInitiator = options?.isInitiator !== false;
  const isEstablished = isInitiator;

  let authErrorFired = false;
  const triggerAuthError = (msg: string) => {
    if (authErrorFired) return;
    authErrorFired = true;
    options?.onAuthError?.(msg);
  };

  // 1. Detect AES-GCM decryption failure (DOMException: OperationError in unhandled rejection)
  const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const isCryptoError =
      reason?.name === 'OperationError' ||
      (reason instanceof DOMException && reason.name === 'OperationError') ||
      (typeof reason?.message === 'string' &&
        (reason.message.toLowerCase().includes('decrypt') ||
         reason.message.toLowerCase().includes('operation-specific')));

    if (isCryptoError) {
      try {
        event.preventDefault();
      } catch {
        // Safe ignore
      }

      if (session.isEstablished) {
        // Host or established peer: someone else sent invalid ciphertext.
        // Broadcast auth rejection via signaling to notify the connecting guest without killing our own session!
        const rejectMsg = {
          type: 'publish',
          topic: roomName,
          data: {
            type: 'auth-rejected',
            roomId: cleanRoomId,
            reason: 'invalid_password',
          },
        };
        provider.signalingConns.forEach(conn => {
          try {
            conn.send(rejectMsg);
          } catch {
            // Safe ignore
          }
        });
      } else {
        // Guest attempting to join who cannot decrypt room data
        triggerAuthError(
          cleanPassword
            ? 'Incorrect room PIN or password. Please verify and try again.'
            : 'This room is password-protected. Please enter the room PIN code.'
        );
      }
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
  }

  // 2. Detect password presence mismatches on the signaling server
  const handleSignalingMessage = (m: any) => {
    if (m && m.type === 'publish' && m.topic === roomName && m.data) {
      if (m.data.type === 'auth-rejected') {
        if (!session.isEstablished) {
          triggerAuthError('Incorrect room PIN or password. Please verify and try again.');
        }
        return;
      }
      if (cleanPassword) {
        // Local peer provided a password, but remote peer sent an unencrypted plain announce
        if (typeof m.data === 'object' && m.data.type === 'announce') {
          triggerAuthError('This room is public and does not require a PIN code.');
        }
      } else {
        // Local peer provided NO password, but remote peer sent a base64 ciphertext string
        if (typeof m.data === 'string' && m.data.length > 20) {
          triggerAuthError('This room is password-protected. Please enter the room PIN code.');
        }
      }
    }
  };

  provider.signalingConns.forEach(conn => {
    conn.on('message', handleSignalingMessage);
  });

  const yTranslations = ydoc.getMap<any>('translations');
  const yKeys = ydoc.getArray<string>('keys');
  const yLanguages = ydoc.getArray<string>('languages');
  const yMeta = ydoc.getMap<any>('metadata');

  // Seed with initial items and metadata ONLY if initiator AND doc is empty
  if (options?.isInitiator !== false) {
    if (
      options?.initialItems &&
      options.initialItems.length > 0 &&
      yKeys.length === 0 &&
      yTranslations.size === 0
    ) {
      ydoc.transact(() => {
        const langs = options.initialLanguages || ['en', 'my'];
        yLanguages.push(langs);

        const keys: string[] = [];
        for (const item of options.initialItems!) {
          keys.push(item.key);
          const cellData: Record<string, string> = {};
          for (const [k, v] of Object.entries(item)) {
            if (k !== 'key') {
              cellData[k] = v || '';
            }
          }
          yTranslations.set(item.key, cellData);
        }
        yKeys.push(keys);
      });
    }

    if (options?.initialProjectName && !yMeta.has('projectName')) {
      yMeta.set('projectName', options.initialProjectName);
    }
  }

  const session: CollabSession = {
    roomId: cleanRoomId,
    ydoc,
    provider,
    yTranslations,
    yKeys,
    yLanguages,
    yMeta,
    isEstablished,
    destroy: () => {
      try {
        if (typeof window !== 'undefined') {
          window.removeEventListener('unhandledrejection', handleUnhandledRejection);
        }
        provider.signalingConns.forEach(conn => {
          conn.off('message', handleSignalingMessage);
        });
        activeSessions.delete(roomName);
        provider.destroy();
        ydoc.destroy();
      } catch {
        // Safe disposal
      }
    },
  };

  activeSessions.set(roomName, session);
  return session;
}

/**
 * Extracts TranslationItem[] and languages[] from a Yjs document
 */
export function extractItemsFromYDoc(ydoc: Y.Doc): {
  items: TranslationItem[];
  languages: string[];
} {
  const yTranslations = ydoc.getMap<any>('translations');
  const yKeys = ydoc.getArray<string>('keys');
  const yLanguages = ydoc.getArray<string>('languages');

  const languages = Array.from(yLanguages.toArray());
  const keys = Array.from(yKeys.toArray());
  const items: TranslationItem[] = [];

  for (const key of keys) {
    const itemData = yTranslations.get(key) || {};
    const item: TranslationItem = {
      key,
      description: itemData.description || '',
    };
    if (itemData.status) {
      item.status = itemData.status;
    }
    if (itemData.namespace) {
      item.namespace = itemData.namespace;
    }
    for (const lang of languages) {
      item[lang] = itemData[lang] || '';
    }
    items.push(item);
  }

  return { items, languages };
}

/**
 * Minimally updates a Y.Array to match the desired array without deleting and recreating identical elements.
 * Uses common prefix/suffix diffing to keep CRDT item identities intact and prevent race conditions.
 */
export function syncYArray(yArray: Y.Array<string>, next: string[]): void {
  const current = yArray.toArray();
  if (current.length === next.length && current.every((v, i) => v === next[i])) {
    return;
  }

  let prefixLen = 0;
  while (
    prefixLen < current.length &&
    prefixLen < next.length &&
    current[prefixLen] === next[prefixLen]
  ) {
    prefixLen++;
  }

  let suffixLen = 0;
  while (
    suffixLen < current.length - prefixLen &&
    suffixLen < next.length - prefixLen &&
    current[current.length - 1 - suffixLen] === next[next.length - 1 - suffixLen]
  ) {
    suffixLen++;
  }

  const toDelete = current.length - prefixLen - suffixLen;
  const toInsert = next.slice(prefixLen, next.length - suffixLen);

  if (toDelete > 0) {
    yArray.delete(prefixLen, toDelete);
  }
  if (toInsert.length > 0) {
    yArray.insert(prefixLen, toInsert);
  }
}

/**
 * Syncs local items change to Yjs doc
 */
export function applyLocalChangeToYDoc(
  ydoc: Y.Doc,
  items: TranslationItem[],
  languages: string[],
  origin: any = 'local'
) {
  const yTranslations = ydoc.getMap<any>('translations');
  const yKeys = ydoc.getArray<string>('keys');
  const yLanguages = ydoc.getArray<string>('languages');

  ydoc.transact(() => {
    // 1. Sync languages list non-destructively
    syncYArray(yLanguages, languages);

    // 2. Sync keys order non-destructively
    const currentKeys = yKeys.toArray();
    const newKeys = items.map(i => i.key);
    syncYArray(yKeys, newKeys);

    // 3. Remove deleted keys from map
    const newKeySet = new Set(newKeys);
    for (const key of currentKeys) {
      if (!newKeySet.has(key)) {
        yTranslations.delete(key);
      }
    }

    // 4. Sync cell values and status without allocating for unchanged rows
    for (const item of items) {
      const hasExisting = yTranslations.has(item.key);
      const existing = yTranslations.get(item.key) || {};
      let changed = !hasExisting;

      for (const [k, v] of Object.entries(item)) {
        if (k !== 'key' && existing[k] !== (v || '')) {
          changed = true;
          break;
        }
      }

      if (!changed && existing.status && !item.status) {
        changed = true;
      }

      if (changed) {
        const updated: Record<string, string> = { ...existing };
        for (const [k, v] of Object.entries(item)) {
          if (k !== 'key' && existing[k] !== (v || '')) {
            updated[k] = v || '';
          }
        }
        if (existing.status && !item.status) {
          delete updated.status;
        }
        yTranslations.set(item.key, updated);
      }
    }
  }, origin);
}

/**
 * Syncs project name changes to Yjs doc metadata
 */
export function applyProjectNameToYDoc(
  ydoc: Y.Doc,
  projectName: string,
  origin: any = 'local'
) {
  const yMeta = ydoc.getMap<any>('metadata');
  if (yMeta.get('projectName') !== projectName) {
    ydoc.transact(() => {
      yMeta.set('projectName', projectName);
    }, origin);
  }
}

/**
 * Extracts project name from Yjs doc metadata
 */
export function extractProjectNameFromYDoc(ydoc: Y.Doc): string | undefined {
  const yMeta = ydoc.getMap<any>('metadata');
  const name = yMeta.get('projectName');
  return typeof name === 'string' && name.trim().length > 0 ? name : undefined;
}
