import type { Diplome } from '../types';

/** Normalise pour une recherche insensible à la casse et aux accents. */
const normaliser = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * Prépare une recherche : tous les mots de la requête doivent figurer dans le texte de l'élément.
 * Les textes ne sont normalisés qu'une fois, à la première recherche (le catalogue compte 5 000 UE).
 */
export function creerRecherche<T>(elements: T[], texte: (e: T) => string): (requete: string) => T[] {
  let index: [T, string][] | undefined;
  return requete => {
    const mots = normaliser(requete).split(/\s+/).filter(Boolean);
    if (mots.length === 0) return elements;
    index ??= elements.map(e => [e, normaliser(texte(e))]);
    return index.filter(([, t]) => mots.every(m => t.includes(m))).map(([e]) => e);
  };
}

export const texteDiplome = (d: Diplome): string => `${d.code} ${d.intitule} ${d.nature}`;
