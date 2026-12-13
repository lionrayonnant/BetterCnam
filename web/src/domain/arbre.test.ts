import { describe, expect, it } from 'vitest';
import fixture from './fixtures/licence-informatique.json';
import { competences, etatNoeud, evaluerDiplome, groupesComplets, prochainesUEs, type Contexte } from './arbre';
import type { Diplome, EntreeProgression, Statut, UE } from '../types';

const diplome = fixture.diplome as Diplome;
const ues = fixture.ues as Record<string, UE>;

const ctx = (statuts: Record<string, Statut | [Statut, number]>): Contexte => ({
  ues,
  progression: Object.fromEntries(
    Object.entries(statuts).map(([code, s]): [string, EntreeProgression] => {
      const [statut, note] = Array.isArray(s) ? s : [s, undefined];
      return [code, { code, nom: ues[code]?.nom ?? code, statut, ...(note !== undefined ? { note } : {}) }];
    }),
  ),
});

const L1 = ['MVA003', 'NFA031', 'NFA032', 'NFA035', 'NFA004', 'MVA004', 'NFA003', 'NFA010'];

describe('etatNoeud', () => {
  it('verrouille une UE dont un prérequis n\'est pas validé', () => {
    expect(etatNoeud(ctx({}), 'NFA032')).toBe('verrouillee');
    expect(etatNoeud(ctx({ NFA031: 'in_progress' }), 'NFA032')).toBe('verrouillee');
    expect(etatNoeud(ctx({ NFA031: 'completed' }), 'NFA032')).toBe('disponible');
  });
  it('reflète le statut suivi', () => {
    const c = ctx({ NFA031: 'completed', NFA032: 'in_progress', NFA003: 'to_do' });
    expect(etatNoeud(c, 'NFA031')).toBe('validee');
    expect(etatNoeud(c, 'NFA032')).toBe('en_cours');
    expect(etatNoeud(c, 'NFA003')).toBe('planifiee');
    expect(etatNoeud(c, 'MVA003')).toBe('disponible');
  });
  it('dispensée vaut validée, ajournée ne valide pas', () => {
    expect(etatNoeud(ctx({ NFA031: 'exempted' }), 'NFA031')).toBe('validee');
    expect(etatNoeud(ctx({ NFA031: 'exempted' }), 'NFA032')).toBe('disponible');
    expect(etatNoeud(ctx({ NFA031: 'failed' }), 'NFA031')).toBe('ajournee');
    expect(etatNoeud(ctx({ NFA031: 'failed' }), 'NFA032')).toBe('verrouillee');
    const ev = evaluerDiplome(ctx({ NFA031: 'exempted', NFA032: 'failed' }), diplome);
    expect(ev.valides).toBe(ues.NFA031.ects);
  });
});

describe('evaluerDiplome', () => {
  it('rien de validé', () => {
    const ev = evaluerDiplome(ctx({}), diplome);
    expect(ev.valides).toBe(0);
    expect(ev.requis).toBeGreaterThan(100);
    expect(ev.complet).toBe(false);
    expect(ev.annees.map(a => a.nom)).toEqual(['L1', 'L2', 'L3']);
  });

  it('L1 complète', () => {
    const ev = evaluerDiplome(ctx(Object.fromEntries(L1.map(c => [c, 'completed']))), diplome);
    expect(ev.annees[0].complet).toBe(true);
    expect(ev.annees[0].valides).toBe(42);
    expect(ev.annees[1].complet).toBe(false);
    expect(groupesComplets(ev)).toHaveLength(1);
  });

  it('retient automatiquement le parcours le plus avancé', () => {
    const ev = evaluerDiplome(ctx({ NFA040: 'completed', NFA042: 'in_progress' }), diplome);
    const segment = ev.annees[1].segments[1];
    expect(segment.alternatives[segment.choisie].libelle).toBe('Parcours Web et internet');
    expect(segment.choixExplicite).toBe(false);
    expect(ev.ues).toContain('NFA040');
    expect(ev.ues).not.toContain('NFA022');
  });

  it('respecte le parcours choisi par l\'utilisateur', () => {
    const ev = evaluerDiplome(ctx({ NFA040: 'completed' }), diplome, { '1/1': 1 });
    const segment = ev.annees[1].segments[1];
    expect(segment.choisie).toBe(1);
    expect(segment.choixExplicite).toBe(true);
    expect(segment.valides).toBe(0);
  });

  it('plafonne un choix aux ECTS requis', () => {
    // « Une UE au choix parmi » : 4 ECTS requis ; deux UE validées ne comptent que pour 4.
    const ev = evaluerDiplome(ctx({ NFA041: 'completed', NFA018: 'completed' }), diplome);
    const choix = ev.annees[1].segments[2].groupes[0];
    expect(choix.requis).toBe(4);
    expect(choix.valides).toBe(4);
    expect(choix.complet).toBe(true);
  });

  it('gère un choix composé (3 domaines parmi 5)', () => {
    const c = ctx({ NFP119: 'completed', NFE108: 'completed', RSX101: 'in_progress', RSX102: 'completed' });
    const compose = evaluerDiplome(c, diplome).annees[2].segments[0].groupes[1];
    expect(compose.requis).toBe(18);
    expect(compose.valides).toBe(18);
    expect(compose.complet).toBe(true);
    expect(compose.sousGroupes?.filter(s => s.complet)).toHaveLength(3);
  });
});

describe('prochainesUEs', () => {
  it('propose les UE disponibles du programme en sautant les verrouillées', () => {
    const c = ctx({ MVA003: 'completed' });
    const prochaines = prochainesUEs(c, evaluerDiplome(c, diplome), 3);
    expect(prochaines).toEqual(['NFA031', 'NFA004', 'MVA004']);
  });
});

describe('competences', () => {
  it('agrège les thématiques des UE suivies', () => {
    const c: Contexte = {
      ues: {
        A: { code: 'A', nom: 'a', ects: 6, thematiques: ['Java', 'Algorithmique'] },
        B: { code: 'B', nom: 'b', ects: 6, thematiques: ['Java'] },
        C: { code: 'C', nom: 'c', ects: 4, thematiques: ['Réseau'] },
        D: { code: 'D', nom: 'd', ects: 6, thematiques: ['Cloud'] },
      },
      progression: {
        A: { code: 'A', nom: 'a', statut: 'completed' },
        B: { code: 'B', nom: 'b', statut: 'completed' },
        C: { code: 'C', nom: 'c', statut: 'in_progress' },
        D: { code: 'D', nom: 'd', statut: 'to_do' },
      },
    };
    const r = competences(c);
    expect(r.map(x => x.nom)).toEqual(['Java', 'Algorithmique', 'Réseau']);
    expect(r[0]).toMatchObject({ ects: 12, rang: 'maitrise', validees: ['A', 'B'] });
    expect(r[1].rang).toBe('pratique');
    expect(r[2]).toMatchObject({ rang: null, enCours: ['C'] });
  });
});
