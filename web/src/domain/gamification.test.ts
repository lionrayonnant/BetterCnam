import { describe, expect, it } from 'vitest';
import fixture from './fixtures/licence-informatique.json';
import { evaluerDiplome } from './arbre';
import {
  badgesObtenus, calculerXP, niveauPourXP, seuilNiveau, serieSemaines, xpUE, XP_ANNEE_COMPLETE, XP_GROUPE_COMPLET,
  type ContexteBadges,
} from './gamification';
import type { Diplome, EntreeProgression, Evenement, UE } from '../types';

const ues = fixture.ues as Record<string, UE>;
const diplome = fixture.diplome as Diplome;

const prog = (entrees: [string, EntreeProgression['statut'], number?][]): Record<string, EntreeProgression> =>
  Object.fromEntries(entrees.map(([code, statut, note]) => [code, { code, nom: code, statut, ...(note !== undefined ? { note } : {}) }]));

const ev = (creeLe: string, extra: Partial<Evenement> = {}): Evenement =>
  ({ id: 0, type: 'statut', code: 'X', donnees: {}, creeLe, ...extra });

describe('XP', () => {
  it('pondère par les ECTS et la note', () => {
    expect(xpUE(6)).toBe(60);
    expect(xpUE(6, 12)).toBe(60);
    expect(xpUE(6, 14)).toBe(75);
    expect(xpUE(6, 16)).toBe(90);
    expect(xpUE(null)).toBe(30);
  });

  it('additionne UE, UE commencées et bonus de programme', () => {
    const L1 = ['MVA003', 'NFA031', 'NFA032', 'NFA035', 'NFA004', 'MVA004', 'NFA003', 'NFA010'];
    const progression = prog([...L1.map((c): [string, 'completed'] => [c, 'completed']), ['NFA008', 'in_progress']]);
    const evaluation = evaluerDiplome({ ues, progression }, diplome);
    const xp = calculerXP(progression, ues, [evaluation]);
    expect(xp.ues).toBe(420);
    expect(xp.commencees).toBe(90);
    expect(xp.groupes).toBe(XP_GROUPE_COMPLET);
    expect(xp.annees).toBe(XP_ANNEE_COMPLETE);
    expect(xp.total).toBe(420 + 90 + XP_GROUPE_COMPLET + XP_ANNEE_COMPLETE);
  });
});

describe('niveaux', () => {
  it('suit une courbe croissante', () => {
    expect(seuilNiveau(1)).toBe(0);
    expect(seuilNiveau(2)).toBe(100);
    expect(seuilNiveau(5)).toBe(800);
  });
  it('calcule le niveau et l\'avancement', () => {
    expect(niveauPourXP(0)).toMatchObject({ niveau: 1, avancement: 0 });
    expect(niveauPourXP(99).niveau).toBe(1);
    const n = niveauPourXP(150);
    expect(n.niveau).toBe(2);
    expect(n.debut).toBe(100);
    expect(n.avancement).toBeCloseTo(50 / 183, 2);
    expect(niveauPourXP(800).titre).toBe('Apprenti·e');
  });
});

describe('serieSemaines', () => {
  const lundi = new Date('2026-03-16T10:00:00Z');
  it('compte les semaines consécutives jusqu\'à aujourd\'hui', () => {
    const evs = ['2026-03-16', '2026-03-10', '2026-03-03', '2026-02-17'].map(d => ev(`${d}T12:00:00Z`));
    expect(serieSemaines(evs, lundi)).toEqual({ actuelle: 3, record: 3 });
  });
  it('ne casse pas la série si la semaine courante est encore vide', () => {
    expect(serieSemaines([ev('2026-03-12T12:00:00Z')], lundi).actuelle).toBe(1);
    expect(serieSemaines([ev('2026-03-05T12:00:00Z')], lundi).actuelle).toBe(0);
  });
  it('ignore les événements importés', () => {
    expect(serieSemaines([ev('2026-03-16T12:00:00Z', { donnees: { importe: true } })], lundi).actuelle).toBe(0);
  });
});

describe('badges', () => {
  const ctx = (c: Partial<ContexteBadges>): ContexteBadges =>
    ({ progression: {}, ues, evenements: [], evaluations: [], diplomesVises: [], ...c });

  it('aucun badge au départ', () => {
    expect(badgesObtenus(ctx({}))).toEqual([]);
  });

  it('débloque les badges de progression', () => {
    const progression = prog([['NFA031', 'completed', 20], ['NFA032', 'in_progress'], ['NFA035', 'in_progress'], ['NFA004', 'in_progress']]);
    const obtenus = badgesObtenus(ctx({ progression, diplomesVises: ['LG02501A'] }));
    expect(obtenus).toEqual(expect.arrayContaining(['objectif', 'premier-pas', 'premiere-ue', 'multitache', 'parfait']));
    expect(obtenus).not.toContain('mention'); // une seule note
    expect(obtenus).not.toContain('ects-30');
  });

  it('stratège : 4 UE planifiées', () => {
    const progression = Object.fromEntries(['A', 'B', 'C', 'D'].map(c => [c, { code: c, nom: c, statut: 'to_do' as const, semestre: '2027-28 S1' }]));
    expect(badgesObtenus(ctx({ progression }))).toContain('stratege');
  });

  it('mention bien avec au moins 3 notes', () => {
    const progression = prog([['NFA031', 'completed', 14], ['NFA032', 'completed', 15], ['NFA035', 'completed', 13]]);
    expect(badgesObtenus(ctx({ progression }))).toContain('mention');
  });
});
