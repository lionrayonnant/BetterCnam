import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { evaluerDiplome, utilePour, type Contexte } from './arbre';
import { uesRestantes } from './planification';
import { anneeEntree, decouper, titreAnnee, titreGroupe } from './programme';
import type { Diplome, Statut, UE } from '../types';

const lire = (f: string) => JSON.parse(readFileSync(new URL(`../../public/data/${f}`, import.meta.url), 'utf8'));
const liste = <T extends { code: string }>(x: T[] | Record<string, T>): T[] => (Array.isArray(x) ? x : Object.values(x));
const ues: Record<string, UE> = Object.fromEntries(liste<UE>(lire('ues.json').ues).map(u => [u.code, u]));
const ingenieurs = liste<Diplome>(lire('diplomes.json').diplomes).filter(d => /^CYC910\dA$/.test(d.code));
const ia = ingenieurs.find(d => d.code === 'CYC9102A')!;

const ctx = (codes: string[], statut: Statut = 'completed', autres: Record<string, Statut> = {}): Contexte => ({
  ues,
  progression: Object.fromEntries([...codes.map((c): [string, Statut] => [c, statut]), ...Object.entries(autres)]
    .map(([code, s]) => [code, { code, nom: code, statut: s }])),
});
const domaines = (c: Contexte) => evaluerDiplome(c, ia).annees[0].segments[0].groupes.find(g => g.groupe.regle)!;

describe('diplôme d\'ingénieur en informatique', () => {
  it.each(ingenieurs.map(d => [d.code, d] as const))('%s : 60 ECTS par an, 180 au total', (_, d) => {
    const ev = evaluerDiplome(ctx([]), d);
    expect(ev.annees.map(a => a.requis)).toEqual([60, 60, 60]);
  });

  it('4 UE dans 3 domaines remplissent les 24 ECTS et closent les 5 domaines', () => {
    const g = domaines(ctx(['RCP105', 'RCP101', 'NFP122', 'NFE108']));
    expect(g).toMatchObject({ requis: 24, valides: 24, complet: true });
    expect(g.sousGroupes!.map(s => s.valides > 0)).toEqual([true, true, true, false, false]);
    expect(g.sousGroupes!.every(s => s.clos)).toBe(true);
  });

  it('4 UE dans 2 domaines ne suffisent pas : il reste un domaine à couvrir', () => {
    const g = domaines(ctx(['RCP105', 'RCP101', 'NFP122', 'NSY115']));
    expect(g).toMatchObject({ valides: 18, complet: false });
    expect(g.sousGroupes!.map(s => s.clos)).toEqual([true, true, false, false, false]);
  });

  it('3 UE dans 3 domaines : la quatrième peut venir de n\'importe où', () => {
    const c = ctx(['RCP105', 'NFP122', 'NFE108'], 'completed', { RSX101: 'in_progress' });
    expect(domaines(c)).toMatchObject({ valides: 18, enCours: 6, complet: false });
    expect(domaines(c).sousGroupes!.some(s => s.clos)).toBe(false);
  });

  it('la première année se termine', () => {
    const communes = ['UTC501', 'UTC502', 'UTC503', 'UTC504', 'UTC505', 'TED001', 'ENG261', 'UAEP05'];
    const annee = evaluerDiplome(ctx([...communes, 'RCP105', 'NFP122', 'NFE108', 'RSX101']), ia).annees[0];
    expect(annee).toMatchObject({ valides: 60, complet: true });
  });

  it('« Trois UE à choisir » se remplit jusqu\'à 18 ECTS', () => {
    const g = evaluerDiplome(ctx(['RCP104', 'RCP219', 'RCP110']), ia).annees[1].segments[0].groupes.find(x => x.groupe.ues?.includes('RCP104'))!;
    expect(g).toMatchObject({ requis: 18, valides: 18, complet: true });
  });

  it('ne planifie pas d\'UE superflue', () => {
    const complet = ctx(['RCP105', 'RCP101', 'NFP122', 'NFE108']);
    const superflues = domaines(complet).sousGroupes!.flatMap(s => s.groupe.ues ?? []);
    const partiel = ctx(['RCP105', 'RCP101']);
    const plan = uesRestantes({ ...partiel, offres: {}, prefs: {} }, evaluerDiplome(partiel, ia)).filter(c => superflues.includes(c));
    expect(plan).toHaveLength(2);
    expect(domaines(ctx(['RCP105', 'RCP101', ...plan])).complet).toBe(true);
  });
});

describe('licence commencée en L3', () => {
  const licence = liste<Diplome>(lire('diplomes.json').diplomes).find(d => d.code === 'LG02501A')!;

  it('ne garde que la L3, avec l\'expérience des admis directs', () => {
    // Un ancien choix explicite de la variante « L1, L2, L3 » ne doit pas l'emporter.
    const ev = evaluerDiplome(ctx([]), licence, { '2/1': 0 }, anneeEntree('LG02501A'));
    expect(ev.annees.map(a => a.nom)).toEqual(['L3']);
    expect(ev.ues).toContain('UAAL0T');
    expect(ev.annees[0].segments.flatMap(s => s.groupes.map(g => titreGroupe(g.groupe))))
      .toEqual(['Tronc commun', '3 domaines de compétences', 'Management et anglais', 'Expérience professionnelle']);
    for (const c of ['UAAL0S', 'NFA031', 'NFA008']) expect(ev.ues).not.toContain(c);
  });

  it('l\'année d\'entrée se change dans les réglages', () => {
    expect(evaluerDiplome(ctx([]), licence, {}, anneeEntree('LG02501A', { LG02501A: 0 })).annees).toHaveLength(3);
    expect(anneeEntree('CYC9106A')).toBe(0);
  });
});

describe('parcours Cybersécurité', () => {
  const cyber = ingenieurs.find(d => d.code === 'CYC9106A')!;

  it('nomme tous les blocs', () => {
    const titres = evaluerDiplome(ctx([]), cyber).annees.map(a => a.segments[0].groupes.map(g => titreGroupe(g.groupe)));
    expect(titres).toEqual([
      ['Tronc commun', '4 UE dans au moins 3 domaines de compétences', 'Métier d\'ingénieur et expérience'],
      ['Cœur cybersécurité', 'Anglais : une UE au choix', 'Ouverture : 6 crédits au choix', 'Métier d\'ingénieur et expérience'],
      ['Cœur cybersécurité', 'Métier d\'ingénieur et expérience'],
    ]);
  });

  it('ne perd pas une UE ajoutée au programme', () => {
    const r = decouper([{ type: 'obligatoire', libelle: '', ues: ['CYB201', 'NEW999'] }], 'CYC9106A');
    expect(r.map(g => [titreGroupe(g), g.ues])).toEqual([['Cœur cybersécurité', ['CYB201']], ['UE obligatoires', ['NEW999']]]);
  });

  it('indique quelles UE préparent la suite', () => {
    const c = ctx([]);
    const utiles = utilePour(c, evaluerDiplome(c, cyber));
    expect(utiles.get('RSX101')).toEqual(['CYB108', 'CYB201']);
    expect(utiles.get('CYB105')).toEqual(['CYB202']);
  });
});

it('titreAnnee rétablit les accents', () => {
  expect(['1ere annee', '2eme annee', 'L1'].map(titreAnnee)).toEqual(['1re année', '2e année', 'L1']);
});

it('titreGroupe raccourcit les intitulés du catalogue', () => {
  const titre = (libelle: string) => titreGroupe({ type: 'choix', libelle });
  expect(titre('UE du bloc génie logiciel à choisir parmi')).toBe('Génie logiciel');
  expect(titre('Trois UE à choisir parmi')).toBe('Trois UE au choix');
  expect(titre('6 crédits à choisir parmi :')).toBe('6 crédits au choix');
  expect(titre('')).toBe('Au choix');
  expect(titreGroupe({ type: 'obligatoire', libelle: '' })).toBe('UE obligatoires');
});
