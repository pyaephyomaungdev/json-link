import { renderCallbackHtml } from './callback.js';

const OAUTH_STATE_COOKIE = 'jsonlink_gh_oauth_state';
const ALLOWED_SCOPES = new Set(['repo', 'public_repo']);

function createRandomHexState(byteLength = 32) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const clientId = env?.GITHUB_CLIENT_ID;
  const clientSecret = env?.GITHUB_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return new Response(
      renderCallbackHtml({
        error:
          'GitHub OAuth is not configured on this server yet. Please use a Personal Access Token (PAT) or configure GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.',
      }),
      {
        status: 503,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Referrer-Policy': 'no-referrer',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      }
    );
  }

  const requestedScope = url.searchParams.get('scope') || 'repo';
  const scope = ALLOWED_SCOPES.has(requestedScope) ? requestedScope : 'repo';
  const state = createRandomHexState(32);
  const redirectUri = `${url.origin}/api/github/callback`;

  const authorizeUrl = new URL('https://github.com/login/oauth/authorize');
  authorizeUrl.searchParams.set('client_id', clientId);
  authorizeUrl.searchParams.set('redirect_uri', redirectUri);
  authorizeUrl.searchParams.set('scope', scope);
  authorizeUrl.searchParams.set('state', state);

  const isHttps = url.protocol === 'https:';
  const cookieAttrs = [
    `${OAUTH_STATE_COOKIE}=${state}`,
    'Path=/api/github',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=600',
  ];
  if (isHttps) {
    cookieAttrs.push('Secure');
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: authorizeUrl.toString(),
      'Set-Cookie': cookieAttrs.join('; '),
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
