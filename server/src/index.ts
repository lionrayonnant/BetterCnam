import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { creerApp } from './app.ts';
import { Depot, ouvrirBase } from './db.ts';

const racine = resolve(import.meta.dirname, '../..');
const port = Number(process.env.PORT ?? 8080);
const hote = process.env.HOST ?? '0.0.0.0';
const cheminBase = resolve(process.env.BETTERCNAM_DB ?? resolve(racine, 'data/bettercnam.sqlite'));
const dossierWeb = resolve(process.env.BETTERCNAM_WEB ?? resolve(racine, 'web/dist'));
const jeton = process.env.BETTERCNAM_TOKEN || undefined;

const db = ouvrirBase(cheminBase);
const depot = new Depot(db);

const app = creerApp({
  depot,
  jeton,
  statique: app => {
    if (!existsSync(dossierWeb)) {
      console.warn(`Front introuvable (${dossierWeb}) : lancez « npm run build ». Seule l'API est servie.`);
      return;
    }
    const root = relative(process.cwd(), dossierWeb) || '.';
    const index = readFileSync(resolve(dossierWeb, 'index.html'), 'utf-8');
    app.use('/assets/*', async (c, next) => {
      await next();
      if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable');
    });
    // index.html et le catalogue doivent être revalidés à chaque visite (nouvelle version, nouvelles données).
    app.use('/*', async (c, next) => {
      await next();
      if (!c.req.path.startsWith('/assets/') && !c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-cache');
    });
    app.use('/*', serveStatic({ root }));
    // Fallback SPA uniquement pour les routes sans extension : un fichier absent reste un 404.
    app.get('*', c => (/\.[a-z0-9]+$/i.test(c.req.path) ? c.notFound() : c.html(index)));
  },
});

const serveur = serve({ fetch: app.fetch, port, hostname: hote }, info => {
  console.log(`BetterCnam sur http://${info.address}:${info.port} (base : ${cheminBase}${jeton ? ', jeton requis' : ''})`);
});

const arreter = () => {
  serveur.close();
  db.close();
  process.exit(0);
};
process.on('SIGINT', arreter);
process.on('SIGTERM', arreter);
