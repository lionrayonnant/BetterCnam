import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { creerApp } from '../src/app.ts';
import { Depot, ouvrirBase } from '../src/db.ts';
import { servirFront } from '../src/front.ts';

describe('Front', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'bettercnam-'));
  after(() => rmSync(dossier, { recursive: true }));
  for (const d of ['assets', 'data']) mkdirSync(join(dossier, d));
  writeFileSync(join(dossier, 'index.html'), '<p>accueil</p>');
  writeFileSync(join(dossier, 'assets/a.js'), '1');
  const catalogue = JSON.stringify({ ues: 'x'.repeat(5000) });
  writeFileSync(join(dossier, 'data/ues.json'), catalogue);
  const app = creerApp({ depot: new Depot(ouvrirBase(':memory:')), statique: a => servirFront(a, dossier) });
  const gzip = { 'Accept-Encoding': 'gzip' };

  it('ne renvoie pas le catalogue inchangé (304)', async () => {
    const r = await app.request('/data/ues.json', { headers: gzip });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('Content-Encoding'), 'gzip');
    assert.equal(r.headers.get('Cache-Control'), 'no-cache');
    const headers = { ...gzip, 'If-None-Match': r.headers.get('ETag')! };
    const inchange = await app.request('/data/ues.json', { headers });
    assert.equal(inchange.status, 304);
    assert.equal(await inchange.text(), '');

    writeFileSync(join(dossier, 'data/ues.json'), catalogue.replace('x', 'y'));
    assert.equal((await app.request('/data/ues.json', { headers })).status, 200);
  });

  it('met les assets en cache, sert l\'accueil aux routes et garde les 404', async () => {
    assert.match((await app.request('/assets/a.js')).headers.get('Cache-Control')!, /immutable/);
    const absent = await app.request('/assets/b.js');
    assert.equal(absent.status, 404);
    assert.equal(absent.headers.get('Cache-Control'), 'no-cache');
    assert.equal(await (await app.request('/parcours')).text(), '<p>accueil</p>');
    assert.equal((await app.request('/api/sante')).headers.get('ETag'), null);
  });
});
