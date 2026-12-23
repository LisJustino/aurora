import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { readReleaseMetadata } from './scripts/release-metadata.mjs';
import { sitePages } from './scripts/site-pages.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const releaseMetadata = readReleaseMetadata(root);
const releases = JSON.parse(readFileSync(resolve(root, 'src/js/data/release-history.json'), 'utf8'));
process.env.VITE_LATEST_NEWS = releases.at(-1).at;
const pageEntries = [
  'index.html',
  'app.html',
  '404.html',
  'terms.html',
  'privacy.html',
  'guia-mei.html',
  'guia-rotina.html',
  'excluir-conta.html',
];
// O endereço de teste de cada branch mostra o design system e só conversa com o banco de desenvolvimento.
const branch = process.env.CF_PAGES_BRANCH;
if (branch && branch !== 'main') {
  pageEntries.push('design-system.html');
  process.env.VITE_SUPABASE_TARGET = 'development';
}

function pagesPreviewNotFound() {
  const outputDirectory = resolve(root, 'dist');
  const notFoundFile = resolve(outputDirectory, '404.html');
  return {
    name: 'aurora-pages-preview-not-found',
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        let pathname;
        try {
          pathname = decodeURIComponent(new URL(request.url || '/', 'http://localhost').pathname);
        } catch {
          return next();
        }
        if (!/^\/(src|icons|pages)(\/|$)/.test(pathname)) return next();

        const requestedFile = resolve(outputDirectory, `.${pathname}`);
        const isInsideOutput = requestedFile.startsWith(`${outputDirectory}${sep}`);
        if (isInsideOutput && existsSync(requestedFile) && statSync(requestedFile).isFile()) return next();
        if (!existsSync(notFoundFile)) return next();

        response.statusCode = 404;
        response.setHeader('Content-Type', 'text/html; charset=utf-8');
        if (request.method === 'HEAD') return response.end();
        createReadStream(notFoundFile).pipe(response);
      });
    },
  };
}

function cloudflareHeadersForLocalTests() {
  const rules = [];
  let currentRule = null;
  for (const line of readFileSync(resolve(root, '_headers'), 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      currentRule = { pattern: line.trim(), headers: [] };
      rules.push(currentRule);
      continue;
    }
    if (!currentRule) continue;
    const header = line.trim();
    if (header.startsWith('! ')) {
      currentRule.headers.push({ name: header.slice(2), remove: true });
      continue;
    }
    const separator = header.indexOf(':');
    if (separator > 0) {
      currentRule.headers.push({
        name: header.slice(0, separator).trim(),
        value: header.slice(separator + 1).trim(),
      });
    }
  }

  const applyHeaders = (request, response, next) => {
    let pathname;
    try {
      pathname = new URL(request.url || '/', 'http://localhost').pathname;
    } catch {
      return next();
    }
    for (const rule of rules) {
      const matches = rule.pattern.endsWith('*')
        ? pathname.startsWith(rule.pattern.slice(0, -1))
        : pathname === rule.pattern;
      if (!matches) continue;
      for (const header of rule.headers) {
        if (header.remove) response.removeHeader(header.name);
        else response.setHeader(header.name, header.value);
      }
    }
    return next();
  };

  return {
    name: 'aurora-cloudflare-headers-local-test',
    configureServer(server) {
      server.middlewares.use(applyHeaders);
    },
    configurePreviewServer(server) {
      server.middlewares.use(applyHeaders);
    },
  };
}

export default defineConfig({
  define: {
    __AURORA_RELEASE_METADATA__: JSON.stringify(releaseMetadata),
  },
  plugins: [sitePages({ root }), cloudflareHeadersForLocalTests(), pagesPreviewNotFound()],
  css: {
    preprocessorOptions: {
      // O Bootstrap 5 ainda usa @import e as funções antigas do Sass.
      scss: { quietDeps: true, silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function'] },
    },
  },
  build: {
    chunkSizeWarningLimit: 550,
    // A CSP só aceita fontes do próprio site (font-src 'self'): fonte nunca vira data: URL, mesmo pequena.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
    rollupOptions: {
      input: pageEntries.map((path) => resolve(root, path)),
      output: {
        manualChunks: (id) => (id.includes('node_modules/@supabase/') ? 'vendor-supabase' : undefined),
      },
    },
  },
});
