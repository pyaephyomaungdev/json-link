import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'path';
import { fileURLToPath } from 'node:url';
import { prerenderDist, renderRouteHtml, routeForUrl } from './scripts/prerender-html.mjs';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

function attachYjsSignaling(httpServer: { on: (event: string, listener: (...args: any[]) => void) => void } | null) {
  if (!httpServer) return;
  import('ws').then(({ WebSocketServer, WebSocket }) => {
    const wss = new WebSocketServer({ noServer: true });
    const topics = new Map<string, Set<InstanceType<typeof WebSocket>>>();

    const send = (conn: InstanceType<typeof WebSocket>, message: unknown) => {
      if (conn.readyState === WebSocket.OPEN) {
        try {
          conn.send(JSON.stringify(message));
        } catch {
          conn.close();
        }
      }
    };

    wss.on('connection', (conn) => {
      const subscribedTopics = new Set<string>();

      conn.on('close', () => {
        subscribedTopics.forEach((topicName) => {
          const subs = topics.get(topicName);
          if (subs) {
            subs.delete(conn);
            if (subs.size === 0) {
              topics.delete(topicName);
            }
          }
        });
        subscribedTopics.clear();
      });

      conn.on('message', (raw) => {
        try {
          const message = JSON.parse(raw.toString());
          if (message && message.type) {
            switch (message.type) {
              case 'subscribe':
                (message.topics || []).forEach((topicName: string) => {
                  if (typeof topicName === 'string') {
                    let subs = topics.get(topicName);
                    if (!subs) {
                      subs = new Set();
                      topics.set(topicName, subs);
                    }
                    subs.add(conn);
                    subscribedTopics.add(topicName);
                  }
                });
                break;
              case 'unsubscribe':
                (message.topics || []).forEach((topicName: string) => {
                  const subs = topics.get(topicName);
                  if (subs) {
                    subs.delete(conn);
                  }
                });
                break;
              case 'publish':
                if (message.topic) {
                  const receivers = topics.get(message.topic);
                  if (receivers) {
                    message.clients = receivers.size;
                    receivers.forEach((receiver) => send(receiver, message));
                  }
                }
                break;
              case 'ping':
                send(conn, { type: 'pong' });
                break;
            }
          }
        } catch {
          // ignore malformed payloads
        }
      });
    });

    httpServer.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url || '', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname === '/_y_signaling' || url.pathname === '/signaling') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    });
  }).catch(() => {});
}

export default defineConfig({
  base: './',
  define: {
    global: 'window',
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'vendor-react';
          if (id.includes('/node_modules/xlsx/')) return 'vendor-xlsx';
          if (id.includes('/node_modules/jszip/')) return 'vendor-jszip';
          if (/\/node_modules\/(yjs|y-webrtc|lib0|simple-peer)\//.test(id)) return 'vendor-collab';
          if (id.includes('/node_modules/lucide-react/')) return 'vendor-icons';
          if (id.includes('/node_modules/@radix-ui/')) return 'vendor-radix';
          return undefined;
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'jsonlink-seo-prerender',
      transformIndexHtml: {
        order: 'post',
        handler(html, ctx) {
          const route = routeForUrl(ctx.originalUrl || '/');
          return renderRouteHtml(html, route);
        },
      },
      closeBundle() {
        const distDir = path.resolve(projectRoot, 'dist');
        const indexPath = path.join(distDir, 'index.html');
        if (!fs.existsSync(indexPath)) return;
        prerenderDist(distDir, process.env);
      },
      // Vite preview's SPA fallback would serve index.html with HTTP 200 for
      // unknown URLs. Cloudflare Pages uses public/_redirects plus 404.html,
      // so preview mirrors that: known routes serve their HTML, everything
      // else is a real 404.
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          const requestUrl = new URL(req.url || '/', 'http://localhost');
          let pathname = decodeURIComponent(requestUrl.pathname);
          const distDir = path.resolve(projectRoot, 'dist');
          if (pathname.length > 1 && pathname.endsWith('/')) {
            res.statusCode = 301;
            res.setHeader('Location', pathname.slice(0, -1) + requestUrl.search);
            res.end();
            return;
          }
          const staticFile = path.resolve(distDir, `.${pathname}`);
          const insideDist = staticFile === distDir || staticFile.startsWith(`${distDir}${path.sep}`);
          if (insideDist && fs.existsSync(staticFile) && fs.statSync(staticFile).isFile()) {
            next();
            return;
          }
          const route = routeForUrl(pathname);
          if (route.id !== 'not-found' && route.path === pathname) {
            req.url = `/${route.output}${requestUrl.search}`;
            next();
            return;
          }
          const missingPage = path.join(distDir, '404.html');
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          if (req.method === 'HEAD' || !fs.existsSync(missingPage)) {
            res.end();
            return;
          }
          res.end(fs.readFileSync(missingPage));
        });
      },
    },
    {
      name: 'ensure-js-mime-type',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url) {
            const urlPath = req.url.split('?')[0];
            if (/\.(js|mjs|ts|tsx)$/.test(urlPath)) {
              res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            }
          }
          next();
        });
      },
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url) {
            const urlPath = req.url.split('?')[0];
            if (/\.(js|mjs|ts|tsx)$/.test(urlPath)) {
              res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            }
          }
          next();
        });
      },
    },
    {
      name: 'yjs-signaling',
      configureServer(server) {
        attachYjsSignaling(server.httpServer);
      },
      configurePreviewServer(server) {
        attachYjsSignaling(server.httpServer);
      },
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    headers: {
      'X-Content-Type-Options': 'nosniff',
    },
  },
});

