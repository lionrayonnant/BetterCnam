/**
 * Semestres universitaires du Cnam : S1 de septembre à janvier, S2 de février à août.
 * Format stocké : « 2025-26 S1 ».
 */
export const semestreDe = (date: Date): string => {
  const mois = date.getMonth(); // 0 = janvier
  const annee = date.getFullYear();
  const debut = mois >= 8 ? annee : annee - 1; // l'année universitaire commence en septembre
  const s = mois >= 8 || mois === 0 ? 'S1' : 'S2';
  return `${debut}-${String((debut + 1) % 100).padStart(2, '0')} ${s}`;
};

/** Semestres proposés : des `recul` dernières années jusqu'à l'année prochaine, du plus récent au plus ancien. */
export const listeSemestres = (maintenant = new Date(), recul = 10): string[] => {
  const courant = Number(semestreDe(maintenant).slice(0, 4));
  const liste: string[] = [];
  for (let a = courant + 1; a >= courant - recul; a--) {
    const libelle = `${a}-${String((a + 1) % 100).padStart(2, '0')}`;
    liste.push(`${libelle} S2`, `${libelle} S1`);
  }
  return liste;
};

/** Clé de tri chronologique. */
export const ordreSemestre = (s: string): number => Number(s.slice(0, 4)) * 10 + (s.endsWith('S2') ? 2 : 1);
