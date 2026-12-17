import { describe, it, expect, vi, afterEach } from 'vitest';
import { onRequestGet as statusGet } from '../api/github/status.js';
import { onRequestGet as authGet } from '../api/github/auth.js';
import { onRequestGet as callbackGet } from '../api/github/callback.js';

describe('Cloudflare GitHub OAuth Pages Functions', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  describe('/api/github/status', () => {
    it('reports configured: false when env vars are missing and true when present', async () => {
      const missingRes = await statusGet({ env: {} });
      expect(missingRes.status).toBe(200);
      expect(await missingRes.json()).toEqual({ configured: false });

      const readyRes = await statusGet({
        env: { GITHUB_CLIENT_ID: 'cid', GITHUB_CLIENT_SECRET: 'csec' },
      });
      expect(readyRes.status).toBe(200);
      expect(await readyRes.json()).toEqual({ configured: true });
    });
  });

  describe('/api/github/auth', () => {
    it('returns 503 CSP-safe callback HTML without inline scripts when OAuth is unconfigured', async () => {
      const res = await authGet({
        request: new Request('https://json-link.pages.dev/api/github/auth'),
        env: {},
      });
      expect(res.status).toBe(503);
      const html = await res.text();
      expect(html).toContain('<meta name="jsonlink-oauth-payload"');
      expect(html).toContain('<script src="/github-oauth-callback.js"></script>');
      expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/i);
    });

    it('redirects to GitHub authorize with HttpOnly state cookie and validated scope', async () => {
      const res = await authGet({
        request: new Request('https://json-link.pages.dev/api/github/auth?scope=public_repo'),
        env: { GITHUB_CLIENT_ID: 'cid_123', GITHUB_CLIENT_SECRET: 'csec_456' },
      });
      expect(res.status).toBe(302);
      const location = new URL(res.headers.get('Location'));
      expect(location.origin).toBe('https://github.com');
      expect(location.pathname).toBe('/login/oauth/authorize');
      expect(location.searchParams.get('client_id')).toBe('cid_123');
      expect(location.searchParams.get('scope')).toBe('public_repo');
      expect(location.searchParams.get('redirect_uri')).toBe(
        'https://json-link.pages.dev/api/github/callback'
      );
      expect(location.searchParams.get('state')).toMatch(/^[0-9a-f]{64}$/);

      const cookie = res.headers.get('Set-Cookie');
      expect(cookie).toContain('jsonlink_gh_oauth_state=');
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');
      expect(cookie).toContain('Secure');
    });
  });

  describe('/api/github/callback', () => {
    it('rejects mismatched OAuth state and clears cookie', async () => {
      const res = await callbackGet({
        request: new Request(
          'https://json-link.pages.dev/api/github/callback?code=abc&state=wrong',
          { headers: { Cookie: 'jsonlink_gh_oauth_state=expected' } }
        ),
        env: { GITHUB_CLIENT_ID: 'cid', GITHUB_CLIENT_SECRET: 'csec' },
      });
      expect(res.status).toBe(400);
      expect(res.headers.get('Set-Cookie')).toContain('Max-Age=0');
      const html = await res.text();
      expect(html).toContain('Invalid or expired OAuth state');
      expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/i);
    });

    it('exchanges code for token + user profile and returns CSP-safe payload HTML', async () => {
      global.fetch = vi.fn().mockImplementation(async (url) => {
        if (String(url).includes('login/oauth/access_token')) {
          return {
            ok: true,
            json: async () => ({ access_token: 'gho_mock_token', scope: 'repo' }),
          };
        }
        if (String(url).includes('api.github.com/user')) {
          return {
            ok: true,
            json: async () => ({
              login: 'octocat',
              name: 'The Octocat',
              avatar_url: 'https://avatars.githubusercontent.com/u/583231',
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      });

      const res = await callbackGet({
        request: new Request(
          'https://json-link.pages.dev/api/github/callback?code=valid_code&state=s123',
          { headers: { Cookie: 'jsonlink_gh_oauth_state=s123' } }
        ),
        env: { GITHUB_CLIENT_ID: 'cid', GITHUB_CLIENT_SECRET: 'csec' },
      });

      expect(res.status).toBe(200);
      expect(res.headers.get('Set-Cookie')).toContain('Max-Age=0');
      const html = await res.text();
      const match = html.match(/<meta name="jsonlink-oauth-payload" content="([^"]+)"/);
      expect(match).not.toBeNull();
      const decoded = JSON.parse(Buffer.from(match[1], 'base64').toString('utf-8'));
      expect(decoded.token).toBe('gho_mock_token');
      expect(decoded.scope).toBe('repo');
      expect(decoded.user).toEqual({
        login: 'octocat',
        name: 'The Octocat',
        avatarUrl: 'https://avatars.githubusercontent.com/u/583231',
      });
      expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/i);
    });
  });
});
