// Bump on every caching change: activate() deletes every cache with another name.
// v2 also purges OAuth callback pages (which embed an access token) cached by older workers.
const CACHE_NAME = 'json-link-v2';

const PRECACHE_URLS = [
  './',
  './index.html',
  './theme-init.js',
  './manifest.json',
  './og-image.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-512.svg',
  './apple-touch-icon.png',
];

function isCacheable(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') return false;
  return !/\bno-store\b/i.test(response.headers.get('Cache-Control') || '');
}

async function matchAppShell() {
  return (await caches.match('./index.html')) || (await caches.match('./')) || Response.error();
}

// Install event: Pre-cache shell assets and skip waiting immediately
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(PRECACHE_URLS).catch(err => {
        console.warn('Failed to pre-cache some assets:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

// Activate event: Clean up previous cache versions and claim clients
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch event: Network-first for navigation requests to ensure fresh deployments;
// Stale-while-revalidate for local static assets; /api/ and cross-origin requests are never intercepted
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Only same-origin GET requests are cacheable. Everything under /api/ stays on the
  // network: the GitHub OAuth callback page contains an access token.
  if (
    event.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname === '/api' ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  // Navigation requests (HTML documents): Network-first with cache fallback
  // This ensures deployments and fresh HTML/JS hashes are loaded immediately without stale version traps
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(networkResponse => {
          if (isCacheable(networkResponse)) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then(cache => {
              cache.put(event.request, responseToCache);
            });
          }
          return networkResponse;
        })
        .catch(() => {
          return matchAppShell();
        })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(cachedResponse => {
      if (cachedResponse) {
        // Fetch in background to update cache (stale-while-revalidate for assets)
        fetch(event.request).then(networkResponse => {
          if (isCacheable(networkResponse)) {
            caches.open(CACHE_NAME).then(cache => {
              cache.put(event.request, networkResponse);
            });
          }
        }).catch(() => {
          // Offline, ignore network fetch failure
        });
        return cachedResponse;
      }

      // Not in cache: fetch from network and cache
      return fetch(event.request).then(networkResponse => {
        if (!isCacheable(networkResponse)) {
          return networkResponse;
        }

        const responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then(cache => {
          cache.put(event.request, responseToCache);
        });

        return networkResponse;
      });
    })
  );
});
