import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { creerApp } from '../src/app.ts';
import { DatabaseSync } from 'node:sqlite';
import { Depot, migrer, ouvrirBase } from '../src/db.ts';

let horloge = 0;
const maintenant = () => new Date(Date.UTC(2026, 0, 1) + horloge++ * 1000).toISOString();

function nouvelleApp(jeton?: string) {
  const depot = new Depot(ouvrirBase(':memory:'), maintenant);
  return { app: creerApp({ depot, jeton }), depot };
}

const json = (methode: string, corps?: unknown, entetes: Record<string, string> = {}) => ({
  method: methode,
  headers: { 'Content-Type': 'application/json', ...entetes },
  body: corps === undefined ? undefined : JSON.stringify(corps),
});

describe('API progression', () => {
  let app: ReturnType<typeof nouvelleApp>['app'];
  beforeEach(() => ({ app } = nouvelleApp()));

  it('crée une entrée et journalise le changement de statut', async () => {
    const r = await app.request('/api/progression/NFA031', json('PUT', { statut: 'in_progress', nom: 'Java' }));
    assert.equal(r.status, 200);
    const e = await r.json();
    assert.equal(e.statut, 'in_progress');
    assert.equal(e.nom, 'Java');

    const etat = await (await app.request('/api/etat')).json();
    assert.deepEqual(Object.keys(etat.progression), ['NFA031']);
    assert.equal(etat.evenements.length, 1);
    assert.deepEqual(etat.evenements[0].donnees, { de: 'not_selected', vers: 'in_progress' });
  });

  it('accepte une note de 0 et permet de l\'effacer', async () => {
    await app.request('/api/progression/NFA031', json('PUT', { statut: 'completed', note: 0 }));
    let e = await (await app.request('/api/progression')).json();
    assert.equal(e.NFA031.note, 0);
    await app.request('/api/progression/NFA031', json('PUT', { note: null }));
    e = await (await app.request('/api/progression')).json();
    assert.equal('note' in e.NFA031, false);
    assert.equal(e.NFA031.statut, 'completed');
  });

  it('conserve les champs non transmis', async () => {
    await app.request('/api/progression/NFA031', json('PUT', { statut: 'completed', note: 14, commentaire: 'bien' }));
    const e = await (await app.request('/api/progression/NFA031', json('PUT', { semestre: '2026-S1' }))).json();
    assert.equal(e.note, 14);
    assert.equal(e.commentaire, 'bien');
    assert.equal(e.semestre, '2026-S1');
  });

  it('refuse les données invalides', async () => {
    for (const [code, corps] of [
      ['NFA031', { statut: 'fini' }],
      ['NFA031', { note: 21 }],
      ['NFA031', { note: '12' }],
      ['nfa 031', { statut: 'to_do' }],
    ] as const) {
      const r = await app.request(`/api/progression/${encodeURIComponent(code)}`, json('PUT', corps));
      assert.equal(r.status, 400, JSON.stringify(corps));
      assert.ok((await r.json()).erreur);
    }
  });

  it('supprime une entrée', async () => {
    await app.request('/api/progression/NFA031', json('PUT', { statut: 'to_do' }));
    assert.equal((await app.request('/api/progression/NFA031', { method: 'DELETE' })).status, 204);
    assert.equal((await app.request('/api/progression/NFA031', { method: 'DELETE' })).status, 404);
  });
});

describe('API profil et badges', () => {
  it('fusionne le profil et supprime les clés à null', async () => {
    const { app } = nouvelleApp();
    await app.request('/api/profil', json('PUT', { diplomes: ['LG02501A'], theme: 'sombre' }));
    const p = await (await app.request('/api/profil', json('PUT', { theme: null }))).json();
    assert.deepEqual(p, { diplomes: ['LG02501A'] });
  });

  it('ne renvoie que les badges nouveaux', async () => {
    const { app } = nouvelleApp();
    const r1 = await (await app.request('/api/badges', json('POST', { ids: ['premiere-ue'] }))).json();
    assert.deepEqual(r1.nouveaux, ['premiere-ue']);
    const r2 = await (await app.request('/api/badges', json('POST', { ids: ['premiere-ue', '30-ects'] }))).json();
    assert.deepEqual(r2.nouveaux, ['30-ects']);
    assert.deepEqual(Object.keys(r2.badges).sort(), ['30-ects', 'premiere-ue']);
  });
});

describe('Import / export', () => {
  const exportV1 = {
    progression: {
      NFA031: { code: 'NFA031', nom: 'Java', statut: 'completed', note: 15, commentaire: 'ok' },
      NFA032: { code: 'NFA032', nom: 'Java objet', statut: 'in_progress' },
      NFA035: { code: 'NFA035', nom: 'Java patterns', statut: 'not_selected' },
    },
    dateExport: '2025-06-01T10:00:00.000Z',
    version: '1.0.0',
    nombreUEs: 3,
  };

  it('importe un export de l\'ancienne version (localStorage)', async () => {
    const { app } = nouvelleApp();
    const r = await app.request('/api/import', json('POST', exportV1));
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { ues: 3 });
    const etat = await (await app.request('/api/etat')).json();
    assert.equal(etat.progression.NFA031.note, 15);
    // historique reconstitué pour les UE suivies + événement d'import
    const statuts = etat.evenements.filter((e: { type: string }) => e.type === 'statut');
    assert.equal(statuts.length, 2);
    assert.equal(statuts[0].creeLe, exportV1.dateExport);
  });

  it('fait un aller-retour export → import sans perte', async () => {
    const { app } = nouvelleApp();
    await app.request('/api/progression/NFA031', json('PUT', { statut: 'completed', note: 12, semestre: '2025-S2' }));
    await app.request('/api/profil', json('PUT', { diplomes: ['LG02501A'] }));
    await app.request('/api/badges', json('POST', { ids: ['premiere-ue'] }));
    const r = await app.request('/api/export');
    assert.match(r.headers.get('Content-Disposition') ?? '', /attachment/);
    const sauvegarde = await r.json();

    const { app: app2 } = nouvelleApp();
    assert.equal((await app2.request('/api/import', json('POST', sauvegarde))).status, 200);
    const etat = await (await app2.request('/api/etat')).json();
    assert.deepEqual(etat.progression, sauvegarde.progression);
    assert.deepEqual(etat.profil, sauvegarde.profil);
    assert.deepEqual(etat.badges, sauvegarde.badges);
    assert.equal(etat.evenements.length, sauvegarde.evenements.length + 1); // + événement « import »
  });

  it('refuse un fichier invalide sans toucher aux données', async () => {
    const { app } = nouvelleApp();
    await app.request('/api/progression/NFA031', json('PUT', { statut: 'to_do' }));
    const r = await app.request('/api/import', json('POST', { progression: { X: { code: 'Y', statut: 'to_do' } } }));
    assert.equal(r.status, 400);
    const p = await (await app.request('/api/progression')).json();
    assert.deepEqual(Object.keys(p), ['NFA031']);
  });
});

describe('Authentification', () => {
  it('exige le jeton quand il est configuré', async () => {
    const { app } = nouvelleApp('secret');
    assert.equal((await app.request('/api/etat')).status, 401);
    assert.equal((await app.request('/api/etat', { headers: { Authorization: 'Bearer faux' } })).status, 401);
    assert.equal((await app.request('/api/etat', { headers: { Authorization: 'Bearer secret' } })).status, 200);
  });
});

describe('Statuts ajournée et dispensée', () => {
  it('accepte failed et exempted', async () => {
    const { app } = nouvelleApp();
    for (const statut of ['failed', 'exempted']) {
      const r = await app.request('/api/progression/NFA031', json('PUT', { statut }));
      assert.equal(r.status, 200);
      assert.equal((await r.json()).statut, statut);
    }
  });

  it('migre une base v1 sans perdre la progression', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`CREATE TABLE progression (code TEXT PRIMARY KEY, nom TEXT NOT NULL DEFAULT '',
      statut TEXT NOT NULL CHECK (statut IN ('not_selected','to_do','in_progress','completed')),
      note REAL, commentaire TEXT, semestre TEXT, maj_le TEXT NOT NULL);
      CREATE TABLE evenements (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, code TEXT,
        donnees TEXT NOT NULL DEFAULT '{}', cree_le TEXT NOT NULL);
      INSERT INTO progression VALUES ('NFA031', 'Java', 'completed', 12, NULL, NULL, '2026-01-01');
      PRAGMA user_version = 1;`);
    migrer(db);
    const depot = new Depot(db);
    assert.equal(depot.entree('NFA031')?.note, 12);
    assert.equal(depot.majEntree('NFA032', { statut: 'failed' }).statut, 'failed');
    assert.equal((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, 2);
  });
});
