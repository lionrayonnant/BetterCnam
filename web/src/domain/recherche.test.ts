import { describe, expect, it } from 'vitest';
import { creerRecherche } from './recherche';

describe('creerRecherche', () => {
  const chercher = creerRecherche(['Réseaux et sécurité', 'Java', 'Sécurité Java'], s => s);
  it('ignore la casse et les accents, dans n\'importe quel ordre de mots', () => {
    expect(chercher('SECURITE')).toEqual(['Réseaux et sécurité', 'Sécurité Java']);
    expect(chercher('java sécu')).toEqual(['Sécurité Java']);
    expect(chercher('cobol')).toEqual([]);
  });
  it('requête vide : tout', () => expect(chercher('  ')).toHaveLength(3));
});
