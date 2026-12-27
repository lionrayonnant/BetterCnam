import { serveStatic } from '@hono/node-server/serve-static';
import type { Hono } from 'hono';
import { etag } from 'hono/etag';
import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

/** Sert le front construit (web/dist) et son catalogue. */
export function servirFront(app: Hono, dossierWeb: string): void {
  if (!existsSync(dossierWeb)) {
    console.warn(`Front introuvable (${dossierWeb}) : lancez « npm run build ». Seule l'API est servie.`);
    return;
  }
  const root = relative(process.cwd(), dossierWeb) || '.';
  const index = readFileSync(resolve(dossierWeb, 'index.html'), 'utf-8');
  // Les fichiers d'assets/ sont nommés d'après leur contenu ; index.html et le catalogue sont revalidés à
  // chaque visite, et l'ETag évite de les renvoyer (et de les recompresser) s'ils n'ont pas changé.
  app.use('/*', async (c, next) => {
    await next();
    const immuable = c.req.path.startsWith('/assets/') && c.res.ok;
    c.header('Cache-Control', immuable ? 'public, max-age=31536000, immutable' : 'no-cache');
  });
  app.use('/*', etag());
  app.use('/*', serveStatic({ root }));
  // Fallback SPA uniquement pour les routes sans extension : un fichier absent reste un 404.
  app.get('*', c => (/\.[a-z0-9]+$/i.test(c.req.path) ? c.notFound() : c.html(index)));
}
