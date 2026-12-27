import type { EntreeProgression } from '../types';

const arrondi = (n: number) => Math.round(n * 100) / 100;
export const somme = (valeurs: number[]): number => valeurs.reduce((a, b) => a + b, 0);

/** UE validées avec une note (les dispenses n'en ont pas). */
export const uesNotees = (ues: EntreeProgression[]) =>
  ues.filter((ue): ue is EntreeProgression & { note: number } => ue.statut === 'completed' && typeof ue.note === 'number');

export const mediane = (valeurs: number[]): number => {
  if (valeurs.length === 0) return 0;
  const tri = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(tri.length / 2);
  return tri.length % 2 === 0 ? (tri[milieu - 1] + tri[milieu]) / 2 : tri[milieu];
};

export const calculerStatistiquesNotes = (ues: EntreeProgression[]) => {
  const notes = uesNotees(ues).map(ue => ue.note);
  if (notes.length === 0) return { moyenne: 0, mediane: 0, meilleureNote: 0, pireNote: 0, nombreNotes: 0 };
  return {
    moyenne: arrondi(somme(notes) / notes.length),
    mediane: arrondi(mediane(notes)),
    meilleureNote: Math.max(...notes),
    pireNote: Math.min(...notes),
    nombreNotes: notes.length,
  };
};

/** Moyenne des notes pondérée par les ECTS (3 ECTS supposés si inconnus). */
export const moyennePonderee = (ues: EntreeProgression[], ects: (code: string) => number | null | undefined): number | null => {
  const notees = uesNotees(ues).map(ue => ({ note: ue.note, poids: ects(ue.code) || 3 }));
  return notees.length ? arrondi(somme(notees.map(n => n.note * n.poids)) / somme(notees.map(n => n.poids))) : null;
};
