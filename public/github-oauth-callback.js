(function () {
  const statusEl = document.getElementById('status');
  const meta = document.querySelector('meta[name="jsonlink-oauth-payload"]');
  if (!meta) {
    if (statusEl) statusEl.textContent = 'Missing OAuth response payload.';
    return;
  }

  const encoded = meta.getAttribute('content') || '';
  meta.remove();

  let payload;
  try {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    payload = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    if (statusEl) statusEl.textContent = 'Failed to decode GitHub OAuth payload.';
    return;
  }

  if (window.opener && !window.opener.closed) {
    window.opener.postMessage(
      Object.assign({ type: 'jsonlink-github-oauth' }, payload),
      window.location.origin
    );
    if (statusEl) {
      statusEl.textContent = payload.error
        ? payload.error
        : 'Signed in! You can close this window.';
    }
    if (!payload.error) {
      window.close();
    }
  } else if (statusEl) {
    statusEl.textContent = payload.error
      ? payload.error
      : 'GitHub sign-in completed. Please return to JSON Link and close this window.';
  }
})();
