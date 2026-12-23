import type { Plugin, ViteDevServer } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { JsonLinkPluginOptions, LocalesDataResponse, SaveLocalesRequest } from './types.js';
import { readLocalesFromDisk, writeLocalesToDisk, isValidLanguageCode } from './fsUtils.js';
import { getDashboardHtml } from './dashboardHtml.js';

const MAX_BODY_BYTES = 10 * 1024 * 1024;

function resolveContainedFile(baseDir: string, rawSubPath: string): { filePath: string | null; traversalAttempt: boolean } {
  const cleanSub = rawSubPath.split('?')[0];
  let decoded: string;
  try {
    decoded = decodeURIComponent(cleanSub);
  } catch {
    return { filePath: null, traversalAttempt: true };
  }
  if (decoded.includes('\0')) {
    return { filePath: null, traversalAttempt: true };
  }

  const normalizedRel = decoded.replace(/^\/+/, '');
  const resolvedBase = path.resolve(baseDir);
  const candidate = path.resolve(resolvedBase, normalizedRel);
  if (candidate !== resolvedBase && !candidate.startsWith(resolvedBase + path.sep)) {
    return { filePath: null, traversalAttempt: true };
  }

  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
    return { filePath: null, traversalAttempt: false };
  }

  try {
    const baseReal = fs.realpathSync(resolvedBase);
    const fileReal = fs.realpathSync(candidate);
    if (!fileReal.startsWith(baseReal + path.sep)) {
      return { filePath: null, traversalAttempt: true };
    }
    return { filePath: fileReal, traversalAttempt: false };
  } catch {
    return { filePath: null, traversalAttempt: false };
  }
}

function isAllowedLocalWriteRequest(req: IncomingMessage): { ok: boolean; reason?: string } {
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return { ok: false, reason: 'Content-Type must be application/json' };
  }

  const secFetchSite = req.headers['sec-fetch-site'];
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return { ok: false, reason: 'Cross-site write requests are forbidden' };
  }

  const origin = req.headers.origin;
  if (origin) {
    try {
      const originUrl = new URL(String(origin));
      const host = req.headers.host;
      if (host) {
        if (originUrl.host !== host) {
          return { ok: false, reason: 'Cross-origin write requests are forbidden' };
        }
      } else {
        const hostname = originUrl.hostname;
        if (hostname !== 'localhost' && hostname !== '127.0.0.1' && hostname !== '::1' && hostname !== '[::1]') {
          return { ok: false, reason: 'Cross-origin write requests are forbidden' };
        }
      }
    } catch {
      return { ok: false, reason: 'Invalid Origin header' };
    }
  }

  return { ok: true };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function findClientDir(rootDir: string): string | null {
  const candidates = [
    path.resolve(__dirname, '../client'),
    path.resolve(__dirname, '../../dist'),
    path.resolve(rootDir, 'dist'),
    path.resolve(rootDir, 'node_modules/@jsonlink/vite-plugin/client'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

export function jsonLink(options: JsonLinkPluginOptions = {}): Plugin {
  const localesDir = options.localesDir || './src/locales';
  const route = (options.route || '/__jsonlink').replace(/\/$/, '');
  const indent = options.indent ?? 2;
  const nested = options.nested;

  let rootDir = process.cwd();

  return {
    name: 'vite-plugin-json-link',
    apply: 'serve', // Strictly runs in development mode, zero overhead in production build

    configResolved(config) {
      rootDir = config.root || process.cwd();
    },

    configureServer(server: ViteDevServer) {
      const resolvedLocalesDir = path.resolve(rootDir, localesDir);

      // Middleware hook
      server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const url = (req.url || '').split('?')[0];

        // 1. Read Locales API
        if (url === `${route}/api/locales` && req.method === 'GET') {
          try {
            const data = readLocalesFromDisk(resolvedLocalesDir, nested);
            const response: LocalesDataResponse = {
              success: true,
              localesDir: path.relative(rootDir, resolvedLocalesDir),
              languages: data.languages,
              records: data.records,
              invalidFiles: data.invalidFiles,
            };
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(response));
          } catch (err: any) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: false, error: err.message }));
          }
          return;
        }

        // 2. Write Locales API
        if (url === `${route}/api/locales` && req.method === 'POST') {
          const authCheck = isAllowedLocalWriteRequest(req);
          if (!authCheck.ok) {
            res.statusCode = 403;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: false, error: authCheck.reason || 'Forbidden' }));
            return;
          }

          let body = '';
          let byteCount = 0;
          let aborted = false;

          req.on('error', () => {
            if (!aborted) {
              aborted = true;
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: false, error: 'Request stream error' }));
            }
          });

          req.on('data', (chunk: Buffer | string) => {
            if (aborted) return;
            const len = typeof chunk === 'string' ? Buffer.byteLength(chunk) : chunk.length;
            byteCount += len;
            if (byteCount > MAX_BODY_BYTES) {
              aborted = true;
              res.statusCode = 413;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: false, error: 'Payload too large' }));
              req.destroy?.();
              return;
            }
            body += chunk;
          });

          req.on('end', () => {
            if (aborted) return;
            try {
              const payload = JSON.parse(body) as SaveLocalesRequest;
              const records = Array.isArray(payload.records) ? payload.records : [];
              const languages = Array.isArray(payload.languages) ? payload.languages : null;

              const removedLanguages = Array.isArray(payload.removedLanguages) ? payload.removedLanguages : [];

              if (!languages || [...languages, ...removedLanguages].some(l => !isValidLanguageCode(l))) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ success: false, error: 'Invalid languages payload' }));
                return;
              }

              const { updatedFiles, skippedFiles } = writeLocalesToDisk(
                resolvedLocalesDir,
                records,
                languages,
                nested,
                indent,
                { removedLanguages }
              );

              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: true, updatedFiles, skippedFiles }));
            } catch (err: any) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: false, error: err.message }));
            }
          });
          return;
        }

        // 3. Redirect route without trailing slash so relative assets resolve properly
        if (url === route) {
          res.statusCode = 302;
          res.setHeader('Location', `${route}/`);
          res.end();
          return;
        }

        const clientDir = findClientDir(rootDir);

        // 4. Serve Dashboard UI (Full SPA index.html or fallback)
        // Matches `${route}/`, `${route}/index.html`, or client subroutes (e.g. `${route}/docs`)
        const isClientPageRequest =
          url === `${route}/` ||
          url === `${route}/index.html` ||
          (url.startsWith(`${route}/`) && !path.extname(url.split('?')[0]));

        if (isClientPageRequest) {
          if (clientDir) {
            const htmlPath = path.join(clientDir, 'index.html');
            let html = fs.readFileSync(htmlPath, 'utf-8');
            const devConfig = JSON.stringify({
              isDevServer: true,
              route,
              apiBase: `${route}/api/locales`,
              localesDir: path.relative(rootDir, resolvedLocalesDir),
            }).replace(/</g, '\\u003c');
            const devConfigScript = `<script>window.__JSONLINK_DEV_MODE__ = ${devConfig};</script>`;
            html = html.replace('<head>', `<head>\n    ${devConfigScript}`);
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(html);
            return;
          } else {
            // Graceful fallback to lightweight dashboard if client bundle not yet built
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(getDashboardHtml(route, path.basename(resolvedLocalesDir)));
            return;
          }
        }

        // 5. Serve client static assets (JS, CSS, icons, fonts)
        if (clientDir && url.startsWith(`${route}/`)) {
          const subPath = url.slice(`${route}/`.length);
          const { filePath, traversalAttempt } = resolveContainedFile(clientDir, subPath);
          if (traversalAttempt) {
            res.statusCode = 403;
            res.end('Forbidden');
            return;
          }
          if (filePath) {
            const ext = path.extname(filePath).toLowerCase();
            const mimeTypes: Record<string, string> = {
              '.js': 'application/javascript; charset=utf-8',
              '.mjs': 'application/javascript; charset=utf-8',
              '.css': 'text/css; charset=utf-8',
              '.svg': 'image/svg+xml',
              '.png': 'image/png',
              '.jpg': 'image/jpeg',
              '.jpeg': 'image/jpeg',
              '.webp': 'image/webp',
              '.ico': 'image/x-icon',
              '.woff2': 'font/woff2',
              '.woff': 'font/woff',
              '.ttf': 'font/ttf',
              '.json': 'application/json; charset=utf-8',
            };
            res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
            fs.createReadStream(filePath).pipe(res);
            return;
          }
        }

        // 6. Fallback for root-relative font requests (e.g. /fonts/noto-sans-myanmar.woff2)
        if (clientDir && url.startsWith('/fonts/')) {
          const { filePath, traversalAttempt } = resolveContainedFile(clientDir, url.slice(1));
          if (traversalAttempt) {
            res.statusCode = 403;
            res.end('Forbidden');
            return;
          }
          if (filePath) {
            res.setHeader('Content-Type', 'font/woff2');
            fs.createReadStream(filePath).pipe(res);
            return;
          }
        }

        next();
      });

      // Print banner in dev server console
      const _printUrls = server.printUrls;
      server.printUrls = () => {
        _printUrls();
        const color = (str: string) => `\x1b[36m${str}\x1b[0m`;
        const dim = (str: string) => `\x1b[2m${str}\x1b[0m`;
        console.log(`  ${color('➜')}  ${dim('JSON Link:')} ${color(`http://localhost:${server.config.server.port || 5173}${route}`)}`);
      };
    },
  };
}
