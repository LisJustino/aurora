// As páginas públicas saem prontas do build: o que está marcado com <!--site:nome--> vem de src/js/site/view.js.
// Em desenvolvimento, os endereços do app abrem app.html, como _redirects faz no ar.
import { createServer } from 'vite';
import { OWN_PATHS } from '../src/js/app/navigation.js';

const VIEW = '/src/js/site/view.js';
const MARK = /<!--site:([\w-]+)-->/g;
const DOCUMENTS = ['/terms', '/privacy', '/guia-mei', '/guia-rotina', '/excluir-conta'];

export function sitePages({ root }) {
  let renderer = null;
  // O Vite do build não sabe rodar os módulos. Um servidor sem porta faz isso.
  const forBuild = () =>
    (renderer ??= createServer({
      root,
      configFile: false,
      appType: 'custom',
      logLevel: 'error',
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      optimizeDeps: { noDiscovery: true },
    }));

  return {
    name: 'aurora-site-pages',
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        const [path, search = ''] = (request.url || '/').split(/(?=\?)/);
        if (OWN_PATHS.includes(path)) request.url = `/app.html${search}`;
        else if (DOCUMENTS.includes(path)) request.url = `${path}.html${search}`;
        next();
      });
    },
    transformIndexHtml: {
      order: 'pre',
      async handler(html, { server }) {
        if (!html.includes('<!--site:')) return html;
        const { parts } = await (server || (await forBuild())).ssrLoadModule(VIEW);
        return html.replace(MARK, (_, name) => {
          if (!parts[name]) throw new Error(`Não existe a parte "${name}" em ${VIEW}.`);
          return parts[name]().s;
        });
      },
    },
    async closeBundle() {
      await (await renderer)?.close();
      renderer = null;
    },
  };
}
