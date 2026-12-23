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

/**
 * Rooms are versioned by document layout. v2 stores one entry per cell; clients that still
 * run the older one-object-per-row layout must not join, or both sides would lose data.
 */
function toRoomName(cleanRoomId: string): string {
  return `jsonlink-collab-v2-${cleanRoomId}`;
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
  const roomName = toRoomName(cleanRoomId);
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
  const roomName = toRoomName(cleanRoomId);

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
      applyLocalChangeToYDoc(ydoc, options.initialItems, options.initialLanguages || ['en', 'my']);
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

const CELL_SEPARATOR = '\u0000';

/** Each cell is its own Y.Map entry, so peers editing different fields of a row never conflict. */
function cellId(key: string, field: string): string {
  return `${key}${CELL_SEPARATOR}${field}`;
}

const isEmptyCell = (value: unknown) => value === undefined || value === null || value === '';

/**
 * Extracts TranslationItem[] and languages[] from a Yjs document
 */
export function extractItemsFromYDoc(ydoc: Y.Doc): {
  items: TranslationItem[];
  languages: string[];
} {
  const cells = ydoc.getMap<any>('translations');
  // Two peers can add the same key or language at the same time.
  const languages = Array.from(new Set(ydoc.getArray<string>('languages').toArray()));
  const keys = new Set(ydoc.getArray<string>('keys').toArray());
  const items: TranslationItem[] = [];

  for (const key of keys) {
    const item: TranslationItem = {
      key,
      description: cells.get(cellId(key, 'description')) || '',
    };
    for (const field of ['status', 'namespace', 'maxLength', 'contextUrl']) {
      const value = cells.get(cellId(key, field));
      if (!isEmptyCell(value)) item[field] = value;
    }
    for (const lang of languages) {
      item[lang] = cells.get(cellId(key, lang)) || '';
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
 * Applies the difference between two lists to a Y.Array, leaving entries that only the
 * document knows about (added by a peer in the meantime) in place.
 */
function mergeYArray(yArray: Y.Array<string>, base: string[], next: string[]): void {
  const current = yArray.toArray();
  const baseSet = new Set(base);
  const nextSet = new Set(next);
  const currentSet = new Set(current);
  const target = next.filter(v => currentSet.has(v) || !baseSet.has(v));
  const targetSet = new Set(target);

  let previous: string | undefined;
  for (const value of current) {
    if (!nextSet.has(value) && !baseSet.has(value)) {
      const at = previous === undefined ? 0 : target.indexOf(previous) + 1;
      target.splice(at, 0, value);
      targetSet.add(value);
    }
    if (targetSet.has(value)) previous = value;
  }
  syncYArray(yArray, target);
}

/**
 * Writes local changes to the Yjs doc.
 *
 * `base` is the state the user was editing. Only cells that differ from it are written, so a
 * peer's newer edit that has not been rendered here yet is not reverted. Without `base` the
 * document is made to match `items` exactly.
 */
export function applyLocalChangeToYDoc(
  ydoc: Y.Doc,
  items: TranslationItem[],
  languages: string[],
  origin: any = 'local',
  base?: { items: TranslationItem[]; languages: string[] }
) {
  const cells = ydoc.getMap<any>('translations');
  const yKeys = ydoc.getArray<string>('keys');
  const yLanguages = ydoc.getArray<string>('languages');

  ydoc.transact(() => {
    const nextKeys = items.map(i => i.key);
    const baseRows = base && new Map(base.items.map(i => [i.key, i]));
    if (base && baseRows) {
      if (base.languages !== languages) mergeYArray(yLanguages, base.languages, languages);
      const baseKeys = base.items.map(i => i.key);
      if (baseKeys.length !== nextKeys.length || baseKeys.some((key, i) => key !== nextKeys[i])) {
        mergeYArray(yKeys, baseKeys, nextKeys);
      }
    } else {
      syncYArray(yLanguages, languages);
      syncYArray(yKeys, nextKeys);
    }

    // Drop the cells of deleted rows
    const liveKeys = new Set(yKeys.toArray());
    const deletedCells: string[] = [];
    cells.forEach((_, id) => {
      if (!liveKeys.has(id.slice(0, id.lastIndexOf(CELL_SEPARATOR)))) deletedCells.push(id);
    });
    deletedCells.forEach(id => cells.delete(id));

    for (const item of items) {
      const baseRow = baseRows?.get(item.key);
      if (baseRow === item) continue;

      const fields = new Set([...Object.keys(item), ...Object.keys(baseRow ?? {})]);
      fields.delete('key');
      if (!baseRow) fields.add('status');
      for (const field of fields) {
        const value = item[field];
        if (baseRow && (baseRow[field] ?? '') === (value ?? '')) continue;

        const id = cellId(item.key, field);
        if (isEmptyCell(value)) {
          if (cells.has(id)) cells.delete(id);
        } else if (cells.get(id) !== value) {
          cells.set(id, value);
        }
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
