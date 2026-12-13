import type { AlternativeProgramme, Diplome, EntreeProgression, GroupeProgramme, Statut, UE } from '../types';

/** État d'une UE dans l'arbre de compétences. */
export type EtatNoeud = 'validee' | 'en_cours' | 'planifiee' | 'disponible' | 'verrouillee';

export interface Contexte {
  progression: Record<string, EntreeProgression>;
  ues: Record<string, UE>;
}

const statut = (ctx: Contexte, code: string): Statut => ctx.progression[code]?.statut ?? 'not_selected';
export const estValidee = (ctx: Contexte, code: string) => statut(ctx, code) === 'completed';
export const ectsUE = (ctx: Contexte, code: string): number => ctx.ues[code]?.ects ?? 0;

/** Prérequis (codes d'UE cités dans la fiche) qui ne sont pas encore validés. */
export const prerequisManquants = (ctx: Contexte, code: string): string[] =>
  (ctx.ues[code]?.prerequisUes ?? []).filter(p => ctx.ues[p] && !estValidee(ctx, p));

export function etatNoeud(ctx: Contexte, code: string): EtatNoeud {
  switch (statut(ctx, code)) {
    case 'completed':
      return 'validee';
    case 'in_progress':
      return 'en_cours';
    case 'to_do':
      return 'planifiee';
    default:
      return prerequisManquants(ctx, code).length > 0 ? 'verrouillee' : 'disponible';
  }
}

// --------------------------------------------------------------------------- évaluation d'un programme

export interface EvaluationGroupe {
  groupe: GroupeProgramme;
  /** ECTS à valider dans ce groupe. */
  requis: number;
  /** ECTS validés comptant pour ce groupe (plafonnés à `requis`). */
  valides: number;
  /** ECTS en cours comptant pour ce groupe (plafonnés au reste à valider). */
  enCours: number;
  complet: boolean;
  sousGroupes?: EvaluationGroupe[];
}

export interface EvaluationSegment {
  cle: string;
  alternatives: AlternativeProgramme[];
  /** Index de l'alternative retenue (choix de l'utilisateur ou la plus avancée). */
  choisie: number;
  choixExplicite: boolean;
  groupes: EvaluationGroupe[];
  requis: number;
  valides: number;
  enCours: number;
  complet: boolean;
}

export interface EvaluationAnnee {
  nom: string;
  segments: EvaluationSegment[];
  requis: number;
  valides: number;
  enCours: number;
  complet: boolean;
}

export interface EvaluationDiplome {
  diplome: Diplome;
  annees: EvaluationAnnee[];
  requis: number;
  valides: number;
  enCours: number;
  pourcentage: number;
  complet: boolean;
  /** UE du programme retenu (alternatives choisies), dans l'ordre du programme. */
  ues: string[];
}

const somme = (valeurs: number[]) => valeurs.reduce((a, b) => a + b, 0);

function ectsParStatut(ctx: Contexte, codes: string[]) {
  let valides = 0;
  let enCours = 0;
  for (const c of codes) {
    const s = statut(ctx, c);
    if (s === 'completed') valides += ectsUE(ctx, c);
    else if (s === 'in_progress') enCours += ectsUE(ctx, c);
  }
  return { valides, enCours };
}

export function evaluerGroupe(ctx: Contexte, g: GroupeProgramme): EvaluationGroupe {
  if (g.sousGroupes?.length) {
    const sousGroupes = g.sousGroupes.map(s => evaluerGroupe(ctx, s));
    const requis = g.ects ?? somme(sousGroupes.map(s => s.requis));
    const valides = Math.min(requis, somme(sousGroupes.map(s => s.valides)));
    const enCours = Math.min(requis - valides, somme(sousGroupes.map(s => s.enCours)));
    return { groupe: g, requis, valides, enCours, complet: valides >= requis, sousGroupes };
  }
  const codes = g.ues ?? [];
  const { valides: v, enCours: e } = ectsParStatut(ctx, codes);
  if (g.type === 'obligatoire') {
    const requis = somme(codes.map(c => ectsUE(ctx, c)));
    return { groupe: g, requis, valides: v, enCours: e, complet: codes.every(c => estValidee(ctx, c)) };
  }
  // Choix : sans ECTS indiqués, on considère qu'une UE suffit.
  const requis = g.ects ?? Math.min(...codes.map(c => ectsUE(ctx, c)).filter(n => n > 0), Infinity);
  const r = Number.isFinite(requis) ? requis : 0;
  const valides = Math.min(r, v);
  return { groupe: g, requis: r, valides, enCours: Math.min(r - valides, e), complet: valides >= r };
}

const uesGroupe = (g: GroupeProgramme): string[] => [...(g.ues ?? []), ...(g.sousGroupes ?? []).flatMap(uesGroupe)];
export const uesAlternative = (a: AlternativeProgramme): string[] => a.groupes.flatMap(uesGroupe);

/**
 * Évalue un diplôme. `choix` associe à chaque segment à alternatives (« annee/segment ») l'index
 * de l'alternative suivie ; à défaut, on retient l'alternative la plus avancée.
 */
export function evaluerDiplome(ctx: Contexte, diplome: Diplome, choix: Record<string, number> = {}): EvaluationDiplome {
  const ues: string[] = [];
  const annees = diplome.annees.map((annee, ia): EvaluationAnnee => {
    const segments = annee.segments.map((segment, is): EvaluationSegment => {
      const cle = `${ia}/${is}`;
      const evaluations = segment.alternatives.map(a => a.groupes.map(g => evaluerGroupe(ctx, g)));
      const explicite = choix[cle] !== undefined && choix[cle] < segment.alternatives.length;
      let choisie = explicite ? choix[cle] : 0;
      if (!explicite) {
        const avancement = evaluations.map(gs => somme(gs.map(g => g.valides + g.enCours / 2)));
        choisie = avancement.indexOf(Math.max(...avancement));
      }
      const groupes = evaluations[choisie] ?? [];
      ues.push(...uesAlternative(segment.alternatives[choisie] ?? { libelle: '', groupes: [] }));
      return {
        cle,
        alternatives: segment.alternatives,
        choisie,
        choixExplicite: explicite,
        groupes,
        requis: somme(groupes.map(g => g.requis)),
        valides: somme(groupes.map(g => g.valides)),
        enCours: somme(groupes.map(g => g.enCours)),
        complet: groupes.every(g => g.complet),
      };
    });
    return {
      nom: annee.nom,
      segments,
      requis: somme(segments.map(s => s.requis)),
      valides: somme(segments.map(s => s.valides)),
      enCours: somme(segments.map(s => s.enCours)),
      complet: segments.every(s => s.complet),
    };
  });
  const requis = somme(annees.map(a => a.requis));
  const valides = somme(annees.map(a => a.valides));
  return {
    diplome,
    annees,
    requis,
    valides,
    enCours: somme(annees.map(a => a.enCours)),
    pourcentage: requis > 0 ? Math.round((valides / requis) * 1000) / 10 : 0,
    complet: annees.length > 0 && annees.every(a => a.complet),
    ues: [...new Set(ues)],
  };
}

/** Groupes complets (feuilles et groupes composés) : sert aux bonus et aux badges. */
export const groupesComplets = (ev: EvaluationDiplome): EvaluationGroupe[] =>
  ev.annees.flatMap(a => a.segments.flatMap(s => s.groupes)).filter(g => g.complet && g.requis > 0);

/** UE du programme que l'on peut commencer maintenant (prérequis validés, non suivies). */
export function prochainesUEs(ctx: Contexte, ev: EvaluationDiplome, limite = 6): string[] {
  const resultat: string[] = [];
  for (const annee of ev.annees) {
    for (const segment of annee.segments) {
      for (const g of segment.groupes) {
        if (g.complet) continue;
        const candidates = g.sousGroupes ? g.sousGroupes.filter(s => !s.complet).flatMap(s => s.groupe.ues ?? []) : g.groupe.ues ?? [];
        for (const code of candidates) {
          if (etatNoeud(ctx, code) === 'disponible' && !resultat.includes(code)) resultat.push(code);
          if (resultat.length >= limite) return resultat;
        }
      }
    }
  }
  return resultat;
}
