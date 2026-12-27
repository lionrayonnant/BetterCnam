import { describe, expect, it } from 'vitest';
import fixture from './fixtures/licence-informatique.json';
import { evaluerDiplome } from './arbre';
import {
  alertesPlan, chargeParSemestre, disponibilite, planifier, resumeOuverture, uesRestantes,
  type ContextePlan,
} from './planification';
import { semestreSuivant, sequenceSemestres } from './semestres';
import type { Diplome, EntreeProgression, Offre, Statut, UE } from '../types';

const ues = fixture.ues as Record<string, UE>;
const diplome = fixture.diplome as Diplome;

const o = (centre: string, periode: Offre['periode']): Offre => ({ centre, periode, modalites: ['Formation ouverte et à distance'] });

const contexte = (
  statuts: Record<string, Statut | [Statut, string]> = {},
  offres: Record<string, Offre[]> = {},
  prefs: ContextePlan['prefs'] = {},
): ContextePlan => ({
  ues,
  offres,
  prefs,
  semestreCourant: '2026-27 S1',
  progression: Object.fromEntries(Object.entries(statuts).map(([code, v]): [string, EntreeProgression] => {
    const [statut, semestre] = Array.isArray(v) ? v : [v, undefined];
    return [code, { code, nom: code, statut, ...(semestre ? { semestre } : {}) }];
  })),
});

describe('semestres', () => {
  it('enchaîne S1 → S2 → S1 de l\'année suivante', () => {
    expect(semestreSuivant('2026-27 S1')).toBe('2026-27 S2');
    expect(semestreSuivant('2026-27 S2')).toBe('2027-28 S1');
    expect(semestreSuivant('2099-00 S2')).toBe('2100-01 S1');
    expect(sequenceSemestres('2026-27 S2', 3)).toEqual(['2026-27 S2', '2027-28 S1', '2027-28 S2']);
  });
});

describe('disponibilite', () => {
  const offres = [o('Paris', 'S1'), o('Liban', 'S2'), o('Grand Est', 'annuel')];
  it('selon le semestre et le centre', () => {
    expect(disponibilite(offres, '2026-27 S1')).toBe('ouverte');
    expect(disponibilite(offres, '2026-27 S2', { centre: 'Paris' })).toBe('fermee');
    expect(disponibilite(offres, '2026-27 S1', { centre: 'Grand Est' })).toBe('ouverte');
    expect(disponibilite(offres, '2026-27 S2', { centre: 'Grand Est' })).toBe('fermee');
    expect(disponibilite([], '2026-27 S2')).toBe('inconnue');
  });
  it('filtre les modalités à distance', () => {
    const presentiel: Offre[] = [{ centre: 'Paris', periode: 'S1', modalites: ['Formation en présentiel soir ou samedi'] }];
    expect(disponibilite(presentiel, '2026-27 S1', { distanceSeulement: true })).toBe('fermee');
  });
  it('résume les ouvertures', () => {
    expect(resumeOuverture([o('Paris', 'S1'), o('Paris', 'S2')])).toBe('S1 et S2');
    expect(resumeOuverture([o('Paris', 'S1S2')], { centre: 'Paris' })).toBe('S1 et S2');
    expect(resumeOuverture([o('Liban', 'S1')], { centre: 'Paris' })).toBe('non ouverte à Paris');
    expect(resumeOuverture(undefined)).toBeNull();
  });
});

describe('charge et alertes', () => {
  it('répartit une UE annuelle sur deux semestres', () => {
    const c = contexte({}, { NFA031: [o('Paris', 'annuel')] });
    expect(Object.fromEntries(chargeParSemestre(c, { NFA031: '2026-27 S1', NFA032: '2026-27 S2' })))
      .toEqual({ '2026-27 S1': 3, '2026-27 S2': 9 });
  });

  it('signale fermeture, prérequis mal ordonné et surcharge', () => {
    const c = contexte(
      { NFA031: ['to_do', '2027-28 S1'], NFA032: ['to_do', '2027-28 S1'], MVA003: ['to_do', '2027-28 S2'], NFA010: ['to_do', '2027-28 S1'] },
      { MVA003: [o('Paris', 'S1')] },
      { ectsMax: 12 },
    );
    const types = alertesPlan(c).map(a => `${a.type}:${a.code ?? a.semestre}`);
    expect(types).toContain('fermee:MVA003');
    expect(types).toContain('prerequis:NFA032'); // NFA031 au même semestre
    expect(types).toContain('surcharge:2027-28 S1'); // 18 ECTS > 12
  });

  it('signale une UE à faire sur un semestre passé', () => {
    const c = contexte({ NFA031: ['to_do', '2024-25 S1'] });
    expect(alertesPlan(c).map(a => a.type)).toContain('passe');
  });
});

describe('uesRestantes', () => {
  it('liste les obligatoires et assez d\'UE pour chaque choix', () => {
    const c = contexte();
    const restantes = uesRestantes(c, evaluerDiplome(c, diplome));
    expect(restantes).toContain('NFA031');
    expect(restantes).toContain('UTC501');
    // L2 : parcours SI retenu par défaut, puis une UE de 4 ECTS hors parcours
    const parcoursSI = ['NFA013', 'NFA011', 'NFA019'];
    expect(restantes).toEqual(expect.arrayContaining(parcoursSI));
    const choixL2 = ['NFA013', 'NFA011', 'NFA041', 'NFA018', 'ELE015', 'BCA001', 'BNF104', 'STA001'];
    expect(restantes.filter(x => choixL2.includes(x) && !parcoursSI.includes(x))).toHaveLength(1);
    // L3 : 3 domaines parmi 5 → 3 UE
    const domaines = [['NFP119', 'NFP121', 'GLG105', 'NSY115'], ['NFE108', 'NFP107', 'SEC101', 'NFE114'], ['NSY103', 'NSY104', 'NSY014', 'SEC102', 'SMB101'], ['RSX101', 'RSX102', 'MUX101', 'CYB105'], ['RCP105', 'RCP101']];
    expect(domaines.filter(d => d.some(x => restantes.includes(x)))).toHaveLength(3);
  });

  it('privilégie les UE déjà suivies dans un choix', () => {
    const c = contexte({ RCP101: 'to_do' });
    expect(uesRestantes(c, evaluerDiplome(c, diplome))).toContain('RCP101');
  });
});

describe('planifier', () => {
  it('respecte prérequis, ouvertures et plafond', () => {
    const c = contexte({}, { NFA031: [o('Paris', 'S1')], NFA032: [o('Paris', 'S1'), o('Paris', 'S2')] }, { ectsMax: 12, centre: 'Paris' });
    const r = planifier(c, ['NFA035', 'NFA032', 'NFA031', 'MVA003', 'NFA010'], '2026-27 S2');
    expect(r.nonPlacees).toEqual([]);
    expect(r.affectations.NFA031).toBe('2027-28 S1'); // fermée au S2
    expect(r.affectations.NFA032).toBe('2027-28 S2'); // après NFA031
    expect(r.affectations.NFA035).toBe('2028-29 S1'); // après NFA032
    const charge = chargeParSemestre(c, r.affectations);
    for (const ects of charge.values()) expect(ects).toBeLessThanOrEqual(12);
    expect(r.fin).toBe('2028-29 S1');
  });

  it('tient compte des UE en cours dans la charge', () => {
    const c = contexte({ NFA010: ['in_progress', '2026-27 S2'], MVA004: ['in_progress', '2026-27 S2'] }, {}, { ectsMax: 12 });
    const r = planifier(c, ['MVA003'], '2026-27 S2');
    expect(r.affectations).toEqual({ MVA003: '2027-28 S1' });
  });

  it('met à part les unités d\'activité (expérience professionnelle)', () => {
    const c = contexte({}, {}, { ectsMax: 12 });
    const r = planifier(c, ['UAAL0S', 'MVA003']);
    expect(r.horsSemestres).toEqual(['UAAL0S']);
    expect(r.affectations.UAAL0S).toBeUndefined();
    expect(Object.fromEntries(chargeParSemestre(c, { UAAL0S: '2027-28 S1', MVA003: '2027-28 S1' }))).toEqual({ '2027-28 S1': 6 });
  });

  it('ne place pas une UE jamais ouverte', () => {
    const c = contexte({}, { MVA003: [o('Liban', 'S1')] }, { centre: 'Paris' });
    expect(planifier(c, ['MVA003']).nonPlacees).toEqual(['MVA003']);
  });
});

describe('prérequis alternatifs', () => {
  const avecAlternative = (): ContextePlan => {
    const c = contexte();
    return { ...c, ues: { ...c.ues, NFA032: { ...c.ues.NFA032, prerequisGroupes: [['NFA031', 'NFA001']] }, NFA001: { code: 'NFA001', nom: 'ancienne UE', ects: 6 } } };
  };

  it('un seul membre validé suffit', () => {
    const c = avecAlternative();
    c.progression = { NFA001: { code: 'NFA001', nom: 'x', statut: 'completed' } };
    const r = planifier(c, ['NFA032'], '2026-27 S2');
    expect(r.affectations.NFA032).toBe('2026-27 S2');
    expect(alertesPlan(c, r.affectations).filter(a => a.type === 'prerequis')).toEqual([]);
  });

  it('libellé « A ou B » quand aucun n\'est prévu', () => {
    const c = avecAlternative();
    c.progression = { NFA032: { code: 'NFA032', nom: 'x', statut: 'to_do', semestre: '2027-28 S1' } };
    expect(alertesPlan(c).map(a => a.message)).toContain("NFA031 ou NFA001, prérequis de NFA032, n'est ni validée ni planifiée");
  });
});
