import type { UE, UEPerso } from '../types';

/** Même règle que le serveur pour les codes de la progression. */
export const CODE_UE_RE = /^[A-Z0-9]{3,12}$/;

export const normaliserCode = (code: string): string => code.toUpperCase().replace(/\s+/g, '');

/** Une UE personnalisée peut compléter une UE retirée ou incomplète, mais pas remplacer une UE du catalogue. */
export const remplacable = (ue: UE | undefined): boolean => !ue || !!ue.retiree || !!ue.incomplet || !!ue.perso;

/** Catalogue enrichi des UE personnalisées (les champs saisis priment). */
export function fusionnerUEsPerso(ues: Record<string, UE>, perso: Record<string, UEPerso> | undefined): Record<string, UE> {
  if (!perso || Object.keys(perso).length === 0) return ues;
  const resultat = { ...ues };
  for (const [code, p] of Object.entries(perso)) {
    if (!remplacable(ues[code])) continue;
    resultat[code] = { ...ues[code], ...p, code, perso: true };
  }
  return resultat;
}

export interface SaisieUEPerso {
  code: string;
  nom: string;
  ects: string;
  departement: string;
}

/**
 * Valide une saisie. « catalogue » : UE du catalogue Cnam, sans les UE personnalisées.
 * « modification » : code de l'UE modifiée (son code ne peut alors pas changer).
 */
export function validerUEPerso(
  saisie: SaisieUEPerso,
  catalogue: Record<string, UE>,
  modification?: string,
): { ue: UEPerso } | { erreur: string } {
  const code = modification ?? normaliserCode(saisie.code);
  if (!CODE_UE_RE.test(code)) return { erreur: 'Code invalide : 3 à 12 lettres ou chiffres (ex. SEC105).' };
  if (!modification && !remplacable(catalogue[code])) {
    return { erreur: `${code} existe déjà au catalogue : suivez-la directement.` };
  }
  const nom = saisie.nom.trim();
  if (!nom) return { erreur: "L'intitulé est obligatoire." };
  if (nom.length > 200) return { erreur: 'Intitulé trop long (200 caractères au plus).' };
  const ue: UEPerso = { code, nom };
  if (saisie.ects.trim()) {
    const ects = Number(saisie.ects.replace(',', '.'));
    if (!Number.isFinite(ects) || ects < 0 || ects > 60) return { erreur: 'Les ECTS doivent être compris entre 0 et 60.' };
    ue.ects = ects;
  }
  const departement = saisie.departement.trim();
  if (departement) ue.departement = departement.slice(0, 120);
  return { ue };
}
