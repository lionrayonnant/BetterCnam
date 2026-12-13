import { describe, expect, it } from 'vitest';
import { alertesCatalogue, type ChangementCatalogue } from './changements';
import type { EntreeProgression, Statut } from '../types';

const prog = (s: Record<string, Statut>): Record<string, EntreeProgression> =>
  Object.fromEntries(Object.entries(s).map(([code, statut]) => [code, { code, nom: code, statut }]));

const h1: ChangementCatalogue = {
  du: '2026-10', au: '2026-11',
  ues: {
    NFA031: { champs: { ects: [6, 4] } },
    NFA032: { retiree: true },
    NFA035: { champs: { offres: true, prerequisGroupes: [[['NFA031']], [['NFA031'], ['NFA032', 'NFA001']]] } },
    MVA003: { champs: { ects: [6, 4] } },
  },
  diplomes: { LG025: 'modifie', CC01: 'retire', XX99: 'ajoute' },
};
const h2: ChangementCatalogue = { du: '2026-11', au: '2026-12', ues: { NFA031: { champs: { ects: [4, 6] } } }, diplomes: {} };

describe('alertesCatalogue', () => {
  it('ne retient que les UE suivies non validées et les diplômes visés', () => {
    const a = alertesCatalogue([h1], prog({ NFA031: 'to_do', NFA032: 'failed', NFA035: 'in_progress', MVA003: 'completed' }), ['LG025']);
    expect(a.map(x => x.code)).toEqual(['LG025', 'NFA031', 'NFA032', 'NFA035']);
    expect(a.find(x => x.code === 'NFA031')?.message).toBe('ECTS : 6 → 4');
    expect(a.find(x => x.code === 'NFA032')?.message).toBe("n'est plus au catalogue");
    expect(a.find(x => x.code === 'NFA035')?.message).toContain('NFA032 ou NFA001');
    expect(a.find(x => x.code === 'NFA035')?.message).toContain('ouvertures');
  });

  it('ignore ce qui a déjà été vu et garde le changement le plus récent', () => {
    const p = prog({ NFA031: 'to_do' });
    expect(alertesCatalogue([h2, h1], p, [])[0].message).toBe('ECTS : 4 → 6');
    expect(alertesCatalogue([h1, h2], p, [], '2026-12')).toEqual([]);
    expect(alertesCatalogue([h1, h2], p, [], '2026-11')).toHaveLength(1);
  });
});
