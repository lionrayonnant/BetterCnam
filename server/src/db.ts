import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * failed : ajournée (tentative non réussie, à repasser) ;
 * exempted : dispensée (VAE, VES, équivalence) — compte comme validée, sans note.
 */
export const STATUTS = ['not_selected', 'to_do', 'in_progress', 'completed', 'failed', 'exempted'] as const;
export type Statut = (typeof STATUTS)[number];

export interface EntreeProgression {
  code: string;
  nom: string;
  statut: Statut;
  note?: number;
  commentaire?: string;
  semestre?: string;
  majLe: string;
}

export interface Evenement {
  id: number;
  type: string;
  code: string | null;
  donnees: Record<string, unknown>;
  creeLe: string;
}

const SCHEMA_VERSION = 2;
const CHECK_STATUT = `CHECK (statut IN (${STATUTS.map(x => `'${x}'`).join(',')}))`;

export function ouvrirBase(chemin: string): DatabaseSync {
  if (chemin !== ':memory:') mkdirSync(dirname(chemin), { recursive: true });
  const db = new DatabaseSync(chemin);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  migrer(db);
  return db;
}

export function migrer(db: DatabaseSync): void {
  const { user_version: version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  if (version >= SCHEMA_VERSION) return;
  const tableProgression = (nom: string) => `
    CREATE TABLE IF NOT EXISTS ${nom} (
      code        TEXT PRIMARY KEY,
      nom         TEXT NOT NULL DEFAULT '',
      statut      TEXT NOT NULL ${CHECK_STATUT},
      note        REAL CHECK (note IS NULL OR (note >= 0 AND note <= 20)),
      commentaire TEXT,
      semestre    TEXT,
      maj_le      TEXT NOT NULL
    );`;
  if (version === 1) {
    // v2 : statuts « ajournée » et « dispensée ». SQLite ne modifie pas une contrainte CHECK : on recrée la table.
    db.exec(`
      BEGIN;
      ${tableProgression('progression_v2')}
      INSERT INTO progression_v2 SELECT code, nom, statut, note, commentaire, semestre, maj_le FROM progression;
      DROP TABLE progression;
      ALTER TABLE progression_v2 RENAME TO progression;
      PRAGMA user_version = ${SCHEMA_VERSION};
      COMMIT;
    `);
    return;
  }
  db.exec(`
    ${tableProgression('progression')}
    CREATE TABLE IF NOT EXISTS evenements (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      type     TEXT NOT NULL,
      code     TEXT,
      donnees  TEXT NOT NULL DEFAULT '{}',
      cree_le  TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS evenements_date ON evenements (cree_le);
    CREATE TABLE IF NOT EXISTS profil (
      cle    TEXT PRIMARY KEY,
      valeur TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS badges (
      id         TEXT PRIMARY KEY,
      obtenu_le  TEXT NOT NULL
    );
    PRAGMA user_version = ${SCHEMA_VERSION};
  `);
}

type Ligne = Record<string, string | number | null>;

const versEntree = (l: Ligne): EntreeProgression => {
  const e: EntreeProgression = {
    code: l.code as string,
    nom: l.nom as string,
    statut: l.statut as Statut,
    majLe: l.maj_le as string,
  };
  if (l.note !== null) e.note = l.note as number;
  if (l.commentaire) e.commentaire = l.commentaire as string;
  if (l.semestre) e.semestre = l.semestre as string;
  return e;
};

export class Depot {
  private readonly db: DatabaseSync;
  private readonly maintenant: () => string;

  constructor(db: DatabaseSync, maintenant: () => string = () => new Date().toISOString()) {
    this.db = db;
    this.maintenant = maintenant;
  }

  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN');
    try {
      const r = fn();
      this.db.exec('COMMIT');
      return r;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  progression(): Record<string, EntreeProgression> {
    const lignes = this.db.prepare('SELECT * FROM progression ORDER BY code').all() as Ligne[];
    return Object.fromEntries(lignes.map(l => [l.code, versEntree(l)]));
  }

  entree(code: string): EntreeProgression | undefined {
    const l = this.db.prepare('SELECT * FROM progression WHERE code = ?').get(code) as Ligne | undefined;
    return l ? versEntree(l) : undefined;
  }

  /** Met à jour une UE et journalise les changements de statut et de note. */
  majEntree(code: string, champs: Partial<Omit<EntreeProgression, 'code' | 'majLe'>>, journaliser = true): EntreeProgression {
    return this.transaction(() => {
      const avant = this.entree(code);
      const apres: EntreeProgression = {
        code,
        nom: champs.nom ?? avant?.nom ?? '',
        statut: champs.statut ?? avant?.statut ?? 'not_selected',
        majLe: this.maintenant(),
      };
      const note = 'note' in champs ? champs.note : avant?.note;
      const commentaire = 'commentaire' in champs ? champs.commentaire : avant?.commentaire;
      const semestre = 'semestre' in champs ? champs.semestre : avant?.semestre;
      if (note !== undefined && note !== null) apres.note = note;
      if (commentaire) apres.commentaire = commentaire;
      if (semestre) apres.semestre = semestre;

      this.db.prepare(`
        INSERT INTO progression (code, nom, statut, note, commentaire, semestre, maj_le)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(code) DO UPDATE SET nom = excluded.nom, statut = excluded.statut, note = excluded.note,
          commentaire = excluded.commentaire, semestre = excluded.semestre, maj_le = excluded.maj_le
      `).run(code, apres.nom, apres.statut, apres.note ?? null, apres.commentaire ?? null, apres.semestre ?? null, apres.majLe);

      if (journaliser) {
        const statutAvant = avant?.statut ?? 'not_selected';
        if (statutAvant !== apres.statut) this.journaliser('statut', code, { de: statutAvant, vers: apres.statut });
        if (avant?.note !== apres.note && apres.note !== undefined) this.journaliser('note', code, { note: apres.note });
      }
      return apres;
    });
  }

  supprimerEntree(code: string): boolean {
    return this.db.prepare('DELETE FROM progression WHERE code = ?').run(code).changes > 0;
  }

  journaliser(type: string, code: string | null, donnees: Record<string, unknown> = {}, creeLe = this.maintenant()): void {
    this.db.prepare('INSERT INTO evenements (type, code, donnees, cree_le) VALUES (?, ?, ?, ?)')
      .run(type, code, JSON.stringify(donnees), creeLe);
  }

  evenements(depuis?: string, limite = 5000): Evenement[] {
    const lignes = (depuis
      ? this.db.prepare('SELECT * FROM evenements WHERE cree_le >= ? ORDER BY id LIMIT ?').all(depuis, limite)
      : this.db.prepare('SELECT * FROM evenements ORDER BY id LIMIT ?').all(limite)) as Ligne[];
    return lignes.map(l => ({
      id: l.id as number,
      type: l.type as string,
      code: l.code as string | null,
      donnees: JSON.parse(l.donnees as string),
      creeLe: l.cree_le as string,
    }));
  }

  profil(): Record<string, unknown> {
    const lignes = this.db.prepare('SELECT cle, valeur FROM profil').all() as { cle: string; valeur: string }[];
    return Object.fromEntries(lignes.map(l => [l.cle, JSON.parse(l.valeur)]));
  }

  majProfil(valeurs: Record<string, unknown>): Record<string, unknown> {
    this.transaction(() => {
      for (const [cle, valeur] of Object.entries(valeurs)) {
        if (valeur === null) this.db.prepare('DELETE FROM profil WHERE cle = ?').run(cle);
        else this.db.prepare('INSERT INTO profil (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur')
          .run(cle, JSON.stringify(valeur));
      }
    });
    return this.profil();
  }

  badges(): Record<string, string> {
    const lignes = this.db.prepare('SELECT id, obtenu_le FROM badges').all() as { id: string; obtenu_le: string }[];
    return Object.fromEntries(lignes.map(l => [l.id, l.obtenu_le]));
  }

  /** Enregistre les badges nouvellement obtenus ; retourne ceux qui étaient inconnus. */
  ajouterBadges(ids: string[]): string[] {
    return this.transaction(() => {
      const nouveaux: string[] = [];
      for (const id of ids) {
        const r = this.db.prepare('INSERT OR IGNORE INTO badges (id, obtenu_le) VALUES (?, ?)').run(id, this.maintenant());
        if (r.changes > 0) {
          nouveaux.push(id);
          this.journaliser('badge', null, { id });
        }
      }
      return nouveaux;
    });
  }

  toutEffacer(): void {
    this.db.exec('DELETE FROM progression; DELETE FROM evenements; DELETE FROM profil; DELETE FROM badges;');
  }

  exporter(): Export {
    return {
      version: '2',
      dateExport: this.maintenant(),
      progression: this.progression(),
      profil: this.profil(),
      badges: this.badges(),
      evenements: this.evenements(undefined, Number.MAX_SAFE_INTEGER),
    };
  }

  /** Remplace toutes les données par un export (v1 : localStorage de l'ancienne version, v2 : serveur). */
  importer(donnees: Import): { ues: number } {
    return this.transaction(() => {
      this.toutEffacer();
      const insert = this.db.prepare(`
        INSERT INTO progression (code, nom, statut, note, commentaire, semestre, maj_le) VALUES (?, ?, ?, ?, ?, ?, ?)`);
      const date = donnees.dateExport ?? this.maintenant();
      for (const e of Object.values(donnees.progression)) {
        insert.run(e.code, e.nom ?? '', e.statut, e.note ?? null, e.commentaire ?? null, e.semestre ?? null, e.majLe ?? date);
      }
      if (donnees.version === '2') {
        for (const ev of donnees.evenements ?? []) this.journaliser(ev.type, ev.code, ev.donnees, ev.creeLe);
        for (const [id, le] of Object.entries(donnees.badges ?? {})) {
          this.db.prepare('INSERT OR IGNORE INTO badges (id, obtenu_le) VALUES (?, ?)').run(id, le);
        }
        for (const [cle, valeur] of Object.entries(donnees.profil ?? {})) {
          this.db.prepare('INSERT INTO profil (cle, valeur) VALUES (?, ?)').run(cle, JSON.stringify(valeur));
        }
      } else {
        // L'ancien format n'a pas d'historique : on en reconstitue un minimal daté de l'export.
        for (const e of Object.values(donnees.progression)) {
          if (e.statut !== 'not_selected') this.journaliser('statut', e.code, { de: 'not_selected', vers: e.statut, importe: true }, date);
        }
      }
      this.journaliser('import', null, { version: donnees.version ?? '1', ues: Object.keys(donnees.progression).length });
      return { ues: Object.keys(donnees.progression).length };
    });
  }
}

export interface Export {
  version: '2';
  dateExport: string;
  progression: Record<string, EntreeProgression>;
  profil: Record<string, unknown>;
  badges: Record<string, string>;
  evenements: Evenement[];
}

export interface Import {
  version?: string;
  dateExport?: string;
  progression: Record<string, Partial<EntreeProgression> & { code: string; statut: Statut }>;
  profil?: Record<string, unknown>;
  badges?: Record<string, string>;
  evenements?: Evenement[];
}
