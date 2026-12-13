import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ajouterHistorique, diffCatalogue } from './diff-catalogue.mjs';

const base = () => ({
  generatedAt: '2026-11-01',
  ues: { NFA031: { nom: 'Java', ects: 6 }, NFA032: { nom: 'Java 2', ects: 6, prerequisGroupes: [['NFA031']] }, RSX101: { nom: 'Réseaux' } },
  offres: { NFA031: [{ centre: 'Paris', periode: 'S1' }] },
  diplomes: { LG025: { ects: 180, annees: [{ nom: 'L1' }] }, CC01: { ects: 12, annees: [] } },
});

describe('diffCatalogue', () => {
  it('rien de changé', () => {
    assert.equal(diffCatalogue(base(), { ...base(), generatedAt: '2026-12-01' }), null);
  });

  it('détecte retraits, ajouts, champs, ouvertures et programmes', () => {
    const apres = base();
    apres.generatedAt = '2026-12-01';
    delete apres.ues.RSX101;
    apres.ues.NFE114 = { nom: 'SI' };
    apres.ues.NFA032.ects = 4;
    apres.offres.NFA031 = [{ centre: 'Paris', periode: 'S2' }];
    apres.diplomes.LG025.annees = [{ nom: 'L1' }, { nom: 'L2' }];
    delete apres.diplomes.CC01;
    const d = diffCatalogue(base(), apres);
    assert.deepEqual(d.ues.RSX101, { retiree: true });
    assert.deepEqual(d.ues.NFE114, { ajoutee: true });
    assert.deepEqual(d.ues.NFA032, { champs: { ects: [6, 4] } });
    assert.deepEqual(d.ues.NFA031, { champs: { offres: true } });
    assert.deepEqual(d.diplomes, { LG025: 'modifie', CC01: 'retire' });
    assert.equal(d.du, '2026-11-01');
    assert.equal(d.au, '2026-12-01');
  });

  it('traite les UE conservées comme retirées comme absentes', () => {
    const avant = base();
    avant.ues.SEC105 = { nom: 'Ancienne', retiree: true };
    const apres = { ...base(), generatedAt: '2026-12-01', ues: { ...base().ues, SEC105: { nom: 'Ancienne', retiree: true } } };
    apres.ues.RSX101 = { nom: 'Réseaux', retiree: true };
    const d = diffCatalogue(avant, apres);
    assert.deepEqual(d.ues, { RSX101: { retiree: true } });
  });

  it("garde un historique borné, sans doublon", () => {
    let h = [];
    for (let i = 1; i <= 14; i++) h = ajouterHistorique(h, { au: String(i) });
    h = ajouterHistorique(h, { au: '14' });
    h = ajouterHistorique(h, null);
    assert.equal(h.length, 12);
    assert.equal(h.at(-1).au, '14');
    assert.equal(h[0].au, '3');
  });
});
