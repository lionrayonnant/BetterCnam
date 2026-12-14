import { describe, expect, it } from 'vitest';
import { calculerStatistiquesNotes, mediane, moyennePonderee } from './stats';
import { EntreeProgression } from '../types';

const ue = (note: number | undefined, statut: EntreeProgression['statut'] = 'completed'): EntreeProgression =>
  ({ code: 'X', nom: 'x', statut, note });

describe('mediane', () => {
  it('nombre impair', () => expect(mediane([3, 1, 2])).toBe(2));
  it('nombre pair : moyenne des deux valeurs centrales', () => expect(mediane([10, 12, 14, 20])).toBe(13));
  it('vide', () => expect(mediane([])).toBe(0));
});

describe('calculerStatistiquesNotes', () => {
  it('prend en compte une note de 0', () => {
    const s = calculerStatistiquesNotes([ue(0), ue(10)]);
    expect(s.nombreNotes).toBe(2);
    expect(s.pireNote).toBe(0);
    expect(s.moyenne).toBe(5);
  });
  it('ignore les UE non terminées et sans note', () => {
    const s = calculerStatistiquesNotes([ue(15, 'in_progress'), ue(undefined), ue(12)]);
    expect(s.nombreNotes).toBe(1);
  });
  it('place 20 dans la tranche 15-20', () => {
    expect(calculerStatistiquesNotes([ue(20)]).repartition).toEqual({ '15-20': 1 });
  });
});

describe('moyennePonderee', () => {
  it('pondère par les ECTS', () => {
    const ues = [{ ...ue(10), code: 'A' }, { ...ue(16), code: 'B' }];
    expect(moyennePonderee(ues, c => (c === 'A' ? 2 : 4))).toBe(14);
  });
  it('null sans note', () => expect(moyennePonderee([ue(undefined)], () => 6)).toBeNull());
});
