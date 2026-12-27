/** « 2025-26 » pour l'année universitaire qui commence en 2025. */
const anneeUniversitaire = (debut: number): string => `${debut}-${String((debut + 1) % 100).padStart(2, '0')}`;

/**
 * Semestres universitaires du Cnam : S1 de septembre à janvier, S2 de février à août.
 * Format stocké : « 2025-26 S1 ».
 */
export const semestreDe = (date: Date): string => {
  const mois = date.getMonth(); // 0 = janvier
  const debut = date.getFullYear() - (mois >= 8 ? 0 : 1); // l'année universitaire commence en septembre
  return `${anneeUniversitaire(debut)} ${mois >= 8 || mois === 0 ? 'S1' : 'S2'}`;
};

/** Semestres proposés : des `recul` dernières années jusqu'à l'année prochaine, du plus récent au plus ancien. */
export const listeSemestres = (maintenant = new Date(), recul = 10): string[] => {
  const prochaine = Number(semestreDe(maintenant).slice(0, 4)) + 1;
  return Array.from({ length: recul + 2 }, (_, i) => anneeUniversitaire(prochaine - i)).flatMap(a => [`${a} S2`, `${a} S1`]);
};

/** Rang chronologique : deux semestres consécutifs ont des rangs consécutifs. */
export const ordreSemestre = (s: string): number => Number(s.slice(0, 4)) * 2 + (s.endsWith('S2') ? 1 : 0);

export const semestreSuivant = (s: string): string =>
  s.endsWith('S1') ? `${s.slice(0, 7)} S2` : `${anneeUniversitaire(Number(s.slice(0, 4)) + 1)} S1`;

export const sequenceSemestres = (depuis: string, nombre: number): string[] => {
  const liste = [depuis];
  while (liste.length < nombre) liste.push(semestreSuivant(liste[liste.length - 1]));
  return liste;
};
