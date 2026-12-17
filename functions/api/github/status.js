export async function onRequestGet({ env }) {
  const configured = Boolean(env?.GITHUB_CLIENT_ID && env?.GITHUB_CLIENT_SECRET);
  return new Response(JSON.stringify({ configured }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
