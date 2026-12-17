const OAUTH_STATE_COOKIE = 'jsonlink_gh_oauth_state';

function encodeBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function escapeHtmlAttr(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = val;
  }
  return cookies;
}

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

export function renderCallbackHtml(payload) {
  const encodedPayload = escapeHtmlAttr(encodeBase64Utf8(JSON.stringify(payload)));
  const isError = Boolean(payload?.error);
  const initialStatus = isError
    ? escapeHtmlAttr(payload.error)
    : 'Completing GitHub sign-in...';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow" />
  <meta name="jsonlink-oauth-payload" content="${encodedPayload}" />
  <title>GitHub Sign-In — JSON Link</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0b0f17; color: #e2e8f0; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; text-align: center; }
    .card { max-width: 420px; width: 100%; background: #111827; border: 1px solid #1f2937; border-radius: 12px; padding: 24px; }
    h1 { font-size: 16px; margin: 0 0 8px; }
    p { font-size: 13px; color: #94a3b8; margin: 0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <h1>JSON Link × GitHub</h1>
    <p id="status">${initialStatus}</p>
  </div>
  <script src="/github-oauth-callback.js"></script>
</body>
</html>`;
}

function buildCallbackResponse(payload, status, isHttps) {
  const clearCookie = [
    `${OAUTH_STATE_COOKIE}=`,
    'Path=/api/github',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isHttps) {
    clearCookie.push('Secure');
  }

  return new Response(renderCallbackHtml(payload), {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Set-Cookie': clearCookie.join('; '),
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const isHttps = url.protocol === 'https:';
  const clientId = env?.GITHUB_CLIENT_ID;
  const clientSecret = env?.GITHUB_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return buildCallbackResponse(
      { error: 'GitHub OAuth is not configured on this server.' },
      503,
      isHttps
    );
  }

  const oauthError = url.searchParams.get('error');
  if (oauthError) {
    const desc = url.searchParams.get('error_description') || oauthError;
    return buildCallbackResponse({ error: desc }, 400, isHttps);
  }

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookies = parseCookies(request.headers.get('Cookie') || '');
  const expectedState = cookies[OAUTH_STATE_COOKIE];

  if (!code || !state || !expectedState || !timingSafeEqual(state, expectedState)) {
    return buildCallbackResponse(
      { error: 'Invalid or expired OAuth state. Please try again.' },
      400,
      isHttps
    );
  }

  try {
    const redirectUri = `${url.origin}/api/github/callback`;
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'json-link',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    });

    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.access_token) {
      return buildCallbackResponse(
        {
          error:
            tokenData.error_description ||
            tokenData.error ||
            'Failed to obtain GitHub access token.',
        },
        400,
        isHttps
      );
    }

    let user;
    try {
      const userRes = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'json-link',
        },
      });
      if (userRes.ok) {
        const userData = await userRes.json();
        if (userData?.login) {
          user = {
            login: userData.login,
            name: userData.name ?? null,
            avatarUrl: userData.avatar_url,
          };
        }
      }
    } catch {
      // Best-effort profile enrichment; do not fail sign-in
    }

    return buildCallbackResponse(
      {
        token: tokenData.access_token,
        scope: tokenData.scope,
        user,
      },
      200,
      isHttps
    );
  } catch (err) {
    return buildCallbackResponse(
      { error: err?.message || 'GitHub OAuth token exchange failed.' },
      502,
      isHttps
    );
  }
}
