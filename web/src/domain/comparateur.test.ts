import { describe, expect, it } from 'vitest';
import fixture from './fixtures/licence-informatique.json';
import { comparerDiplomes } from './comparateur';
import type { Diplome, UE } from '../types';

const licence = fixture.diplome as Diplome;
const ues = fixture.ues as Record<string, UE>;
const petit: Diplome = {
  code: 'CC01', intitule: 'Certificat Java', nature: 'Certificat', ects: 12, url: '',
  annees: [{ nom: 'Année 1', segments: [{ alternatives: [{ libelle: '', groupes: [{ type: 'obligatoire', libelle: 'Java', ues: ['NFA031', 'NFA032'] }] }] }] }],
};
const ctx = (progression: Record<string, 'completed' | 'exempted' | 'in_progress'>) => ({
  ues,
  progression: Object.fromEntries(Object.entries(progression).map(([code, statut]) => [code, { code, nom: code, statut }])),
});

describe('comparerDiplomes', () => {
  it('classe par avancement et liste les UE qui comptent', () => {
    const r = comparerDiplomes(ctx({ NFA031: 'completed', MVA003: 'exempted' }), [licence, petit], {}, false, { LG02501A: 0 });
    expect(r.map(c => c.evaluation.diplome.code)).toEqual(['CC01', licence.code]);
    expect(r[0].uesComptees).toEqual(['NFA031']);
    expect(r[0].restants).toBe(petit.ects! - ues.NFA031.ects!);
    expect(r[1].uesComptees).toEqual(expect.arrayContaining(['NFA031', 'MVA003']));
  });

  it('écarte les diplômes sans UE validée, sauf demande contraire', () => {
    const c = ctx({ NFA031: 'in_progress' });
    expect(comparerDiplomes(c, [licence, petit])).toEqual([]);
    expect(comparerDiplomes(c, [licence, petit], {}, true)).toHaveLength(2);
  });
});
