import type { Diplome } from '../types';
import { anneeEntree } from './programme';
import { estValidee, evaluerDiplome, type Contexte, type EvaluationDiplome } from './arbre';

export interface Comparaison {
  evaluation: EvaluationDiplome;
  /** ECTS encore à valider. */
  restants: number;
  /** UE validées qui comptent pour ce diplôme (parcours retenu). */
  uesComptees: string[];
}

/**
 * Évalue chaque diplôme du catalogue avec la progression actuelle, du plus avancé au moins avancé.
 * Sans `tous`, ne garde que les diplômes où au moins une UE validée compte.
 */
export function comparerDiplomes(
  ctx: Contexte,
  diplomes: Diplome[],
  parcours: Record<string, Record<string, number>> = {},
  tous = false,
  entrees?: Record<string, number>,
): Comparaison[] {
  return diplomes
    .map((d): Comparaison => {
      const evaluation = evaluerDiplome(ctx, d, parcours[d.code], anneeEntree(d.code, entrees));
      return {
        evaluation,
        restants: Math.max(0, evaluation.requis - evaluation.valides),
        uesComptees: evaluation.ues.filter(c => estValidee(ctx, c)),
      };
    })
    .filter(c => c.evaluation.requis > 0 && (tous || c.uesComptees.length > 0))
    .sort((a, b) =>
      b.evaluation.pourcentage - a.evaluation.pourcentage
      || a.restants - b.restants
      || a.evaluation.diplome.intitule.localeCompare(b.evaluation.diplome.intitule));
}
