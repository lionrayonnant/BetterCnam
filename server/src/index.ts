import { serve } from '@hono/node-server';
import { resolve } from 'node:path';
import { creerApp } from './app.ts';
import { Depot, ouvrirBase } from './db.ts';
import { servirFront } from './front.ts';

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
  statique: app => servirFront(app, dossierWeb),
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
