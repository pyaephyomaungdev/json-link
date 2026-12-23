import fs from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const source = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const ORIGIN = 'https://json-link.pages.dev';

function loadWorker({ cacheNames = [], headers = {} } = {}) {
  const handlers = {};
  const stored = [];
  const deleted = [];
  const cache = {
    addAll: async () => {},
    put: async request => {
      stored.push(request.url);
    },
  };
  const response = () => {
    const res = new Response('body', { status: 200, headers });
    Object.defineProperty(res, 'type', { value: 'basic' });
    return res;
  };
  vm.runInNewContext(source, {
    URL,
    Response,
    console,
    self: {
      location: { origin: ORIGIN },
      addEventListener: (name, handler) => {
        handlers[name] = handler;
      },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
    caches: {
      open: async () => cache,
      match: async () => undefined,
      keys: async () => cacheNames,
      delete: async name => deleted.push(name),
    },
    fetch: async () => response(),
  });

  const request = async (url, mode = 'navigate') => {
    let responded;
    handlers.fetch({
      request: { url, mode, method: 'GET' },
      respondWith: promise => {
        responded = promise;
      },
    });
    await responded;
    await new Promise(resolve => setTimeout(resolve, 0));
    return Boolean(responded);
  };
  return { handlers, stored, deleted, request };
}

describe('service worker caching', () => {
  it('never intercepts or stores the OAuth callback page', async () => {
    const worker = loadWorker();
    expect(await worker.request(`${ORIGIN}/api/github/callback?code=a&state=b`)).toBe(false);
    expect(worker.stored).toEqual([]);
  });

  it('honours Cache-Control: no-store', async () => {
    const worker = loadWorker({ headers: { 'Cache-Control': 'no-store' } });
    await worker.request(`${ORIGIN}/docs`);
    expect(worker.stored).toEqual([]);
  });

  it('ignores cross-origin requests and still caches app pages and assets', async () => {
    const worker = loadWorker();
    expect(await worker.request('https://api.github.com/user', 'cors')).toBe(false);
    await worker.request(`${ORIGIN}/docs`);
    await worker.request(`${ORIGIN}/assets/app.js`, 'no-cors');
    expect(worker.stored).toEqual([`${ORIGIN}/docs`, `${ORIGIN}/assets/app.js`]);
  });

  it('purges caches written by older workers on activate', async () => {
    const worker = loadWorker({ cacheNames: ['json-link-v1.1.0-csp', 'json-link-v2'] });
    let done;
    worker.handlers.activate({
      waitUntil: promise => {
        done = promise;
      },
    });
    await done;
    expect(worker.deleted).toEqual(['json-link-v1.1.0-csp']);
  });
});
