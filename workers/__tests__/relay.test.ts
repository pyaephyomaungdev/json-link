import { describe, expect, it, vi } from 'vitest';
import { RELAY_LIMITS, SignalingRelay, isAllowedOrigin } from '../relay';

const socket = () => ({ send: vi.fn(), close: vi.fn() });
const json = JSON.stringify;

describe('SignalingRelay', () => {
  it('delivers published messages only to subscribers and reports their number', () => {
    const relay = new SignalingRelay();
    const [a, b, c] = [socket(), socket(), socket()];
    [a, b, c].forEach(s => relay.connect(s));
    relay.receive(a, json({ type: 'subscribe', topics: ['room'] }));
    relay.receive(b, json({ type: 'subscribe', topics: ['room'] }));
    relay.receive(a, json({ type: 'publish', topic: 'room', data: 1 }));
    expect(JSON.parse(b.send.mock.calls[0][0])).toEqual({ type: 'publish', topic: 'room', data: 1, clients: 2 });
    expect(c.send).not.toHaveBeenCalled();
  });

  it('answers pings and ignores malformed messages', () => {
    const relay = new SignalingRelay();
    const a = socket();
    relay.connect(a);
    ['{', 'null', '[]', json({ type: 'subscribe', topics: 5 })].forEach(m => relay.receive(a, m));
    relay.receive(a, json({ type: 'ping' }));
    expect(a.send.mock.calls).toEqual([[json({ type: 'pong' })]]);
    expect(a.close).not.toHaveBeenCalled();
  });

  it('closes connections that send oversized messages', () => {
    const relay = new SignalingRelay();
    const a = socket();
    relay.connect(a);
    relay.receive(a, 'x'.repeat(RELAY_LIMITS.messageChars + 1));
    expect(a.close).toHaveBeenCalledWith(1009, 'Message too large');
  });

  it('closes flooding connections and refills the allowance over time', () => {
    let now = 0;
    const relay = new SignalingRelay(() => now);
    const a = socket();
    relay.connect(a);
    const ping = json({ type: 'ping' });
    for (let i = 0; i < RELAY_LIMITS.burst; i++) relay.receive(a, ping);
    now += 1000;
    for (let i = 0; i < RELAY_LIMITS.messagesPerSecond; i++) relay.receive(a, ping);
    expect(a.close).not.toHaveBeenCalled();
    relay.receive(a, ping);
    expect(a.close).toHaveBeenCalledWith(1008, 'Rate limit exceeded');
  });

  it('checks the origin allowlist', () => {
    expect(isAllowedOrigin('https://a.dev', undefined)).toBe(true);
    expect(isAllowedOrigin('https://a.dev', 'https://a.dev, https://b.dev')).toBe(true);
    expect(isAllowedOrigin('https://evil.dev', 'https://a.dev')).toBe(false);
    expect(isAllowedOrigin(null, 'https://a.dev')).toBe(false);
  });
});
