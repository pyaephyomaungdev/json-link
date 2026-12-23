export interface CollabPeerUser {
  name: string;
  color: string;
  activeCell?: { key: string; field: string } | null;
  pointer?: { x: number; y: number } | null;
  scroll?: { left: number; top: number } | null;
  clientID?: number;
  lastSeen?: number;
}

/**
 * Returns a 2-character uppercase initials badge for a peer (e.g., 'HA' for 'Hawk-30')
 */
export function getPeerInitials(name: string): string {
  if (!name) return '??';
  const clean = name.trim();
  const letterParts = clean.split(/[\s-_]+/).filter(p => /[A-Za-z]/.test(p));
  if (letterParts.length >= 2 && letterParts[0] && letterParts[1]) {
    return (letterParts[0][0] + letterParts[1][0]).toUpperCase();
  }
  const justAlpha = clean.replace(/[^A-Za-z]/g, '');
  if (justAlpha.length >= 2) {
    return justAlpha.slice(0, 2).toUpperCase();
  }
  const alphanumeric = clean.replace(/[^A-Za-z0-9]/g, '');
  if (alphanumeric.length >= 1) {
    return alphanumeric.slice(0, 2).toUpperCase();
  }
  return '??';
}

const PUBLIC_SIGNALING_SERVERS = [
  'wss://y-webrtc.fly.dev',
  'wss://y-webrtc-signaling.fly.dev',
];

export function parseSignalingUrls(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map(url => url.trim())
    .filter(url => /^wss?:\/\//.test(url));
}

/**
 * Set VITE_SIGNALING_URLS at build time (comma-separated) to use your own relay from
 * workers/. The shared public relays are only used when it is not set.
 */
const configuredServers = parseSignalingUrls(import.meta.env?.VITE_SIGNALING_URLS);

export const DEFAULT_SIGNALING_SERVERS =
  configuredServers.length > 0 ? configuredServers : PUBLIC_SIGNALING_SERVERS;

/**
 * Resolves the optimal signaling servers for the current environment.
 * In local development (localhost), it prepends the Vite dev signaling server endpoint.
 */
export function getEffectiveSignalingServers(customServers?: string[]): string[] {
  if (customServers && customServers.length > 0) {
    return customServers;
  }
  const servers = [...DEFAULT_SIGNALING_SERVERS];
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.local')) {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      servers.unshift(`${proto}//${window.location.host}/_y_signaling`);
    }
  }
  return servers;
}

export const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

export interface TurnServerConfig {
  url: string;
  username?: string;
  credential?: string;
}

const STORAGE_KEY_TURN_SERVERS = 'jsonlink_turn_servers';

/** Retrieve user-configured TURN/STUN relay servers from local storage */
export function getStoredTurnServers(): TurnServerConfig[] {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TURN_SERVERS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/** Save custom TURN/STUN relay servers to local storage */
export function saveStoredTurnServers(servers: TurnServerConfig[]): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_TURN_SERVERS, JSON.stringify(servers));
  } catch {}
}

/** Builds the full RTCIceServer array including default STUN and custom TURN relays */
export function buildEffectiveIceServers(customTurn?: TurnServerConfig[]): RTCIceServer[] {
  const custom = customTurn || getStoredTurnServers();
  const list: RTCIceServer[] = [...DEFAULT_ICE_SERVERS];
  for (const s of custom) {
    if (s.url && s.url.trim()) {
      list.push({
        urls: s.url.trim(),
        username: s.username?.trim() || undefined,
        credential: s.credential?.trim() || undefined,
      });
    }
  }
  return list;
}

export const COLLAB_PALETTE = [
  '#3b82f6', // 1. Blue
  '#10b981', // 2. Emerald
  '#f97316', // 3. Orange
  '#8b5cf6', // 4. Violet
  '#ec4899', // 5. Pink
  '#06b6d4', // 6. Cyan
  '#f59e0b', // 7. Amber
  '#14b8a6', // 8. Teal
  '#e11d48', // 9. Rose
  '#6366f1', // 10. Indigo
  '#84cc16', // 11. Lime
  '#a855f7', // 12. Purple
];

const ANIMAL_NAMES = [
  'Panda',
  'Falcon',
  'Otter',
  'Fox',
  'Dolphin',
  'Koala',
  'Lynx',
  'Hawk',
  'Cheetah',
  'Penguin',
];

/**
 * Finds the first unused color from the palette to guarantee distinct colors for up to 12 peers
 */
export function getNextAvailablePeerColor(usedColors: string[] = []): string {
  const usedSet = new Set(usedColors.map(c => c.toLowerCase()));
  for (const color of COLLAB_PALETTE) {
    if (!usedSet.has(color.toLowerCase())) {
      return color;
    }
  }
  return COLLAB_PALETTE[usedColors.length % COLLAB_PALETTE.length];
}

/**
 * Normalizes room IDs by stripping extra spaces, converting to lowercase.
 * If 10 alpha characters are provided without hyphens, formats into canonical 'xxx-xxxx-xxx'.
 */
export function normalizeCollabRoomId(roomId: string): string {
  const trimmed = roomId.trim().toLowerCase();
  const alphanumericOnly = trimmed.replace(/[^a-z0-9]/g, '');
  if (alphanumericOnly.length === 10 && /^[a-z]+$/.test(alphanumericOnly)) {
    return `${alphanumericOnly.slice(0, 3)}-${alphanumericOnly.slice(3, 7)}-${alphanumericOnly.slice(7, 10)}`;
  }
  return trimmed.replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
}

/**
 * Generates a cryptographically secure, human-friendly 3-4-3 segmented room format (e.g. 'yfq-khjt-efn')
 */
export function generateCollabRoomId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz';
  const part = (len: number) => {
    const bytes = new Uint8Array(len);
    crypto.getRandomValues(bytes);
    let res = '';
    for (let i = 0; i < len; i++) {
      res += chars.charAt(bytes[i] % chars.length);
    }
    return res;
  };
  return `${part(3)}-${part(4)}-${part(3)}`;
}

/**
 * Generates a random peer username and distinct avatar color using cryptographically secure random values
 */
export function generateRandomPeerProfile(usedColors: string[] = []): { name: string; color: string } {
  const bytes = new Uint8Array(2);
  crypto.getRandomValues(bytes);
  const animal = ANIMAL_NAMES[bytes[0] % ANIMAL_NAMES.length];
  const num = 10 + (bytes[1] % 90);
  const color = getNextAvailablePeerColor(usedColors);
  return {
    name: `${animal}-${num}`,
    color,
  };
}
