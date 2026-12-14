// Sauvegarde à chaud de la base SQLite (VACUUM INTO) avec rotation.
//   node src/sauvegarde.ts [dossier] [nombre à conserver]
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const racine = resolve(import.meta.dirname, '../..');
const base = resolve(process.env.BETTERCNAM_DB ?? join(racine, 'data/bettercnam.sqlite'));
const dossier = resolve(process.argv[2] ?? process.env.BETTERCNAM_SAUVEGARDES ?? join(racine, 'data/sauvegardes'));
const conserver = Number(process.argv[3] ?? process.env.BETTERCNAM_SAUVEGARDES_NB ?? 7);

mkdirSync(dossier, { recursive: true });
const horodatage = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const cible = join(dossier, `bettercnam-${horodatage}.sqlite`);

const db = new DatabaseSync(base, { readOnly: true });
db.exec(`VACUUM INTO '${cible.replaceAll("'", "''")}'`);
db.close();
console.log(`Sauvegarde : ${cible}`);

const anciennes = readdirSync(dossier).filter(f => /^bettercnam-.*\.sqlite$/.test(f)).sort().reverse().slice(conserver);
for (const f of anciennes) {
  rmSync(join(dossier, f));
  console.log(`Supprimée : ${f}`);
}
