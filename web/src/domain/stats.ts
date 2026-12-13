import { StatistiquesNotes, EntreeProgression } from '../types';

export const mediane = (valeurs: number[]): number => {
  if (valeurs.length === 0) return 0;
  const tri = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(tri.length / 2);
  return tri.length % 2 === 0 ? (tri[milieu - 1] + tri[milieu]) / 2 : tri[milieu];
};

const arrondi = (n: number) => Math.round(n * 100) / 100;

export const calculerStatistiquesNotes = (ues: EntreeProgression[]): StatistiquesNotes => {
  const notes = ues
    .filter(ue => ue.statut === 'completed' && typeof ue.note === 'number' && !Number.isNaN(ue.note))
    .map(ue => ue.note as number);

  if (notes.length === 0) {
    return { moyenne: 0, mediane: 0, meilleureNote: 0, pireNote: 0, nombreNotes: 0, repartition: {} };
  }

  const repartition: Record<string, number> = {};
  for (const note of notes) {
    const bas = Math.min(Math.floor(note / 5) * 5, 15);
    const tranche = `${bas}-${bas === 15 ? 20 : bas + 4}`;
    repartition[tranche] = (repartition[tranche] || 0) + 1;
  }

  return {
    moyenne: arrondi(notes.reduce((s, n) => s + n, 0) / notes.length),
    mediane: arrondi(mediane(notes)),
    meilleureNote: Math.max(...notes),
    pireNote: Math.min(...notes),
    nombreNotes: notes.length,
    repartition,
  };
};

/** Moyenne des notes pondérée par les ECTS (3 ECTS supposés si inconnus). */
export const moyennePonderee = (ues: EntreeProgression[], ects: (code: string) => number | null | undefined): number | null => {
  let somme = 0;
  let poids = 0;
  for (const ue of ues) {
    if (ue.statut !== 'completed' || typeof ue.note !== 'number') continue;
    const p = ects(ue.code) || 3;
    somme += ue.note * p;
    poids += p;
  }
  return poids ? arrondi(somme / poids) : null;
};
