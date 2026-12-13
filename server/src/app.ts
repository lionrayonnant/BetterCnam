import { Hono } from 'hono';
import { bearerAuth } from 'hono/bearer-auth';
import { bodyLimit } from 'hono/body-limit';
import { compress } from 'hono/compress';
import { HTTPException } from 'hono/http-exception';
import { Depot, STATUTS, type Import, type Statut } from './db.ts';

export interface Options {
  depot: Depot;
  /** Si défini, l'API exige l'en-tête « Authorization: Bearer <jeton> ». */
  jeton?: string;
}

const CODE_RE = /^[A-Z0-9]{3,12}$/;

const erreur = (message: string, status: 400 | 404 = 400): never => {
  throw new HTTPException(status, { message });
};

function validerChamps(corps: unknown): Record<string, unknown> {
  if (!corps || typeof corps !== 'object' || Array.isArray(corps)) erreur('Corps JSON attendu');
  const c = corps as Record<string, unknown>;
  const champs: Record<string, unknown> = {};
  if ('statut' in c) {
    if (!STATUTS.includes(c.statut as Statut)) erreur(`Statut invalide : ${String(c.statut)}`);
    champs.statut = c.statut;
  }
  if ('note' in c) {
    if (c.note === null) champs.note = undefined;
    else if (typeof c.note !== 'number' || Number.isNaN(c.note) || c.note < 0 || c.note > 20) erreur('La note doit être comprise entre 0 et 20');
    else champs.note = c.note;
  }
  for (const cle of ['nom', 'commentaire', 'semestre'] as const) {
    if (cle in c) {
      if (c[cle] !== null && typeof c[cle] !== 'string') erreur(`${cle} doit être une chaîne`);
      if (typeof c[cle] === 'string' && (c[cle] as string).length > 5000) erreur(`${cle} trop long`);
      champs[cle] = c[cle] ?? undefined;
    }
  }
  return champs;
}

export function validerImport(donnees: unknown): Import {
  if (!donnees || typeof donnees !== 'object') erreur('Format de fichier invalide');
  const d = donnees as Import;
  if (!d.progression || typeof d.progression !== 'object') erreur('Format de fichier invalide : progression manquante');
  for (const [code, e] of Object.entries(d.progression)) {
    if (!e || typeof e !== 'object' || e.code !== code || !CODE_RE.test(code) || !STATUTS.includes(e.statut)) {
      erreur(`Entrée invalide pour ${code}`);
    }
    if (e.note !== undefined && e.note !== null && (typeof e.note !== 'number' || e.note < 0 || e.note > 20)) {
      erreur(`Note invalide pour ${code}`);
    }
  }
  return d;
}

export function creerApi({ depot, jeton }: Options): Hono {
  const api = new Hono();

  if (jeton) api.use('*', bearerAuth({ token: jeton }));
  api.use('*', bodyLimit({ maxSize: 10 * 1024 * 1024 }));

  api.get('/sante', c => c.json({ ok: true }));

  /** Tout l'état utilisateur en un appel, pour le démarrage de l'application. */
  api.get('/etat', c => c.json({
    progression: depot.progression(),
    profil: depot.profil(),
    badges: depot.badges(),
    evenements: depot.evenements(),
  }));

  api.get('/progression', c => c.json(depot.progression()));

  api.put('/progression/:code', async c => {
    const code = c.req.param('code');
    if (!CODE_RE.test(code)) erreur('Code UE invalide');
    const champs = validerChamps(await c.req.json().catch(() => null));
    return c.json(depot.majEntree(code, champs as Parameters<Depot["majEntree"]>[1]));
  });

  api.delete('/progression/:code', c => {
    if (!depot.supprimerEntree(c.req.param('code'))) erreur('UE inconnue', 404);
    return c.body(null, 204);
  });

  api.get('/evenements', c => c.json(depot.evenements(c.req.query('depuis'))));

  api.get('/profil', c => c.json(depot.profil()));
  api.put('/profil', async c => {
    const corps = await c.req.json().catch(() => null);
    if (!corps || typeof corps !== 'object' || Array.isArray(corps)) erreur('Corps JSON attendu');
    return c.json(depot.majProfil(corps as Record<string, unknown>));
  });

  api.get('/badges', c => c.json(depot.badges()));
  api.post('/badges', async c => {
    const corps = await c.req.json().catch(() => null) as { ids?: unknown };
    if (!Array.isArray(corps?.ids) || !corps.ids.every(i => typeof i === 'string' && i.length < 64)) erreur('ids attendus');
    return c.json({ nouveaux: depot.ajouterBadges(corps.ids as string[]), badges: depot.badges() });
  });

  api.get('/export', c => {
    const date = new Date().toISOString().slice(0, 10);
    c.header('Content-Disposition', `attachment; filename="bettercnam-${date}.json"`);
    return c.json(depot.exporter());
  });

  api.post('/import', async c => {
    const donnees = validerImport(await c.req.json().catch(() => null));
    return c.json(depot.importer(donnees));
  });

  api.delete('/donnees', c => {
    depot.toutEffacer();
    return c.body(null, 204);
  });

  api.onError((e, c) => {
    if (e instanceof HTTPException) {
      if (e.status === 401) return e.getResponse();
      return c.json({ erreur: e.message }, e.status);
    }
    console.error(e);
    return c.json({ erreur: 'Erreur interne' }, 500);
  });

  return api;
}

export function creerApp(options: Options & { statique?: (app: Hono) => void }): Hono {
  const app = new Hono();
  app.use('*', compress());
  app.route('/api', creerApi(options));
  options.statique?.(app);
  return app;
}
