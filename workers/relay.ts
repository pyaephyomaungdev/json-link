/**
 * Topic relay speaking the y-webrtc signaling protocol, with limits so that one client cannot
 * exhaust a shared relay. Free of Cloudflare types so it can be unit tested.
 */

export interface RelaySocket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export const RELAY_LIMITS = {
  connections: 1000,
  /** A WebRTC offer is a few KB; encrypted rooms add base64 overhead. */
  messageChars: 64 * 1024,
  topicsPerConnection: 20,
  topicChars: 200,
  /** Joining a busy room sends a burst of ICE candidates to every peer. */
  burst: 400,
  messagesPerSecond: 40,
};

interface Session {
  topics: Set<string>;
  tokens: number;
  lastRefill: number;
}

export class SignalingRelay {
  private sessions = new Map<RelaySocket, Session>();

  constructor(private readonly now: () => number = Date.now) {}

  get isFull(): boolean {
    return this.sessions.size >= RELAY_LIMITS.connections;
  }

  connect(socket: RelaySocket): void {
    this.sessions.set(socket, { topics: new Set(), tokens: RELAY_LIMITS.burst, lastRefill: this.now() });
  }

  disconnect(socket: RelaySocket): void {
    this.sessions.delete(socket);
  }

  receive(socket: RelaySocket, data: unknown): void {
    const session = this.sessions.get(socket);
    if (!session) return;
    if (!this.takeToken(session)) {
      this.reject(socket, 1008, 'Rate limit exceeded');
      return;
    }
    if (typeof data !== 'string' || data.length > RELAY_LIMITS.messageChars) {
      this.reject(socket, 1009, 'Message too large');
      return;
    }

    let message: any;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }

    const topics: unknown[] = Array.isArray(message?.topics) ? message.topics : [];
    switch (message?.type) {
      case 'subscribe':
        for (const topic of topics) {
          if (session.topics.size >= RELAY_LIMITS.topicsPerConnection) break;
          if (typeof topic === 'string' && topic.length <= RELAY_LIMITS.topicChars) {
            session.topics.add(topic);
          }
        }
        break;
      case 'unsubscribe':
        topics.forEach(topic => session.topics.delete(topic as string));
        break;
      case 'publish':
        this.publish(message);
        break;
      case 'ping':
        this.send(socket, JSON.stringify({ type: 'pong' }));
        break;
    }
  }

  private publish(message: any): void {
    if (typeof message.topic !== 'string') return;
    const receivers = [...this.sessions].filter(([, session]) => session.topics.has(message.topic));
    const payload = JSON.stringify({ ...message, clients: receivers.length });
    receivers.forEach(([socket]) => this.send(socket, payload));
  }

  private send(socket: RelaySocket, payload: string): void {
    try {
      socket.send(payload);
    } catch {
      this.reject(socket, 1011, 'Send failed');
    }
  }

  private reject(socket: RelaySocket, code: number, reason: string): void {
    this.sessions.delete(socket);
    try {
      socket.close(code, reason);
    } catch {
      // Already closed
    }
  }

  private takeToken(session: Session): boolean {
    const now = this.now();
    const refill = ((now - session.lastRefill) / 1000) * RELAY_LIMITS.messagesPerSecond;
    session.tokens = Math.min(RELAY_LIMITS.burst, session.tokens + refill);
    session.lastRefill = now;
    if (session.tokens < 1) return false;
    session.tokens -= 1;
    return true;
  }
}

/** Empty or missing `allowed` accepts every origin, for self-hosted relays used by any site. */
export function isAllowedOrigin(origin: string | null, allowed: string | undefined): boolean {
  const list = (allowed ?? '').split(',').map(o => o.trim()).filter(Boolean);
  return list.length === 0 || (origin !== null && list.includes(origin));
}
