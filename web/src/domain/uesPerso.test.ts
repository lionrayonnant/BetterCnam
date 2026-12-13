import { describe, expect, it } from 'vitest';
import { fusionnerUEsPerso, validerUEPerso } from './uesPerso';
import type { UE } from '../types';

const catalogue: Record<string, UE> = {
  NFA031: { code: 'NFA031', nom: 'Java', ects: 6 },
  SEC105: { code: 'SEC105', nom: 'Contrôle d’accès', retiree: true },
  CYB103: { code: 'CYB103', nom: 'Crypto', ects: 6, incomplet: true },
};
const saisie = (champs: Partial<Record<'code' | 'nom' | 'ects' | 'departement', string>>) =>
  ({ code: '', nom: '', ects: '', departement: '', ...champs });

describe('UE personnalisées', () => {
  it('normalise le code et convertit les ECTS', () => {
    expect(validerUEPerso(saisie({ code: ' abc 12 ', nom: ' Stage ', ects: '4,5' }), catalogue))
      .toEqual({ ue: { code: 'ABC12', nom: 'Stage', ects: 4.5 } });
  });

  it('refuse un code invalide, un intitulé vide ou des ECTS hors bornes', () => {
    expect(validerUEPerso(saisie({ code: 'A-1', nom: 'x' }), catalogue)).toHaveProperty('erreur');
    expect(validerUEPerso(saisie({ code: 'ABC123', nom: ' ' }), catalogue)).toHaveProperty('erreur');
    expect(validerUEPerso(saisie({ code: 'ABC123', nom: 'x', ects: '90' }), catalogue)).toHaveProperty('erreur');
  });

  it('refuse une UE active du catalogue mais complète une UE retirée ou incomplète', () => {
    expect(validerUEPerso(saisie({ code: 'nfa031', nom: 'x' }), catalogue)).toEqual({ erreur: expect.stringContaining('NFA031') });
    expect(validerUEPerso(saisie({ code: 'SEC105', nom: 'Contrôle d’accès', ects: '6' }), catalogue)).toHaveProperty('ue');
    expect(validerUEPerso(saisie({ code: 'CYB103', nom: 'Crypto' }), catalogue)).toHaveProperty('ue');
  });

  it('fusionne sans écraser le catalogue actif', () => {
    const ues = fusionnerUEsPerso(catalogue, {
      SEC105: { code: 'SEC105', nom: 'Contrôle d’accès', ects: 6 },
      NFA031: { code: 'NFA031', nom: 'Pirate' },
      PERSO1: { code: 'PERSO1', nom: 'Projet' },
    });
    expect(ues.SEC105).toMatchObject({ ects: 6, retiree: true, perso: true });
    expect(ues.NFA031.nom).toBe('Java');
    expect(ues.PERSO1).toEqual({ code: 'PERSO1', nom: 'Projet', perso: true });
    expect(fusionnerUEsPerso(catalogue, undefined)).toBe(catalogue);
  });
});
