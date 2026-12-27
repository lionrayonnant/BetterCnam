import { describe, expect, it } from 'vitest';
import { appliquerChamps } from './store';
import type { Etat } from './types';

const vide: Etat = { progression: {}, profil: {}, badges: {}, evenements: [] };
const java = { code: 'NFA031', nom: 'Java' };

describe('appliquerChamps', () => {
  it('crée l\'entrée et journalise le statut et la note', () => {
    const e = appliquerChamps(vide, java, { statut: 'completed', note: 0 });
    expect(e.progression.NFA031).toEqual({ ...java, statut: 'completed', note: 0 });
    expect(e.evenements.map(x => [x.type, x.donnees])).toEqual([
      ['statut', { de: 'not_selected', vers: 'completed' }],
      ['note', { note: 0 }],
    ]);
  });

  it('efface les champs vidés, conserve les autres, sans événement inutile', () => {
    const avant = appliquerChamps(vide, java, { statut: 'completed', note: 12, commentaire: 'bien', semestre: '2025-26 S1' });
    const e = appliquerChamps(avant, { code: 'NFA031', nom: 'autre' }, { note: null, commentaire: '' });
    expect(e.progression.NFA031).toEqual({ ...java, statut: 'completed', semestre: '2025-26 S1' });
    expect(e.evenements).toHaveLength(avant.evenements.length);
    expect(avant.progression.NFA031.note).toBe(12);
  });
});
