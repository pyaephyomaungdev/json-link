/**
 * Cloudflare Workers + Durable Objects WebSocket Signaling Server for JSON Link
 * Implements y-webrtc signaling protocol (subscribe, unsubscribe, publish, ping/pong).
 *
 * Free Tier Eligible:
 * - 100,000 requests/day
 * - Durable Objects included on free tier
 * - Deploy via `npx wrangler deploy`
 */

import { SignalingRelay, isAllowedOrigin } from './relay';

export interface Env {
  SIGNALING_ROOMS: DurableObjectNamespace;
  /** Comma-separated origins allowed to connect. Leave empty to accept every origin. */
  ALLOWED_ORIGINS?: string;
}

export class SignalingRoom {
  private relay = new SignalingRelay();

  async fetch(_request: Request): Promise<Response> {
    if (this.relay.isFull) {
      return new Response('Signaling relay is at capacity', { status: 503 });
    }

    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    this.relay.connect(server);

    server.addEventListener('message', event => this.relay.receive(server, event.data));
    const closeHandler = () => this.relay.disconnect(server);
    server.addEventListener('close', closeHandler);
    server.addEventListener('error', closeHandler);

    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const upgradeHeader = request.headers.get('Upgrade');
    if (upgradeHeader !== 'websocket') {
      return new Response(
        'JSON Link P2P WebRTC Signaling Server (Cloudflare Worker Tier)\nStatus: Healthy',
        {
          status: 200,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        }
      );
    }

    if (!isAllowedOrigin(request.headers.get('Origin'), env.ALLOWED_ORIGINS)) {
      return new Response('Origin not allowed', { status: 403 });
    }

    const id = env.SIGNALING_ROOMS.idFromName('global-signaling-relay');
    const roomObject = env.SIGNALING_ROOMS.get(id);
    return roomObject.fetch(request);
  },
};
