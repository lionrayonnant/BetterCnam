import { groupesAlternative } from './programme';
import { estStatutValide, type AlternativeProgramme, type Diplome, type EntreeProgression, type GroupeProgramme, type Statut, type UE } from '../types';

/** État d'une UE dans l'arbre de compétences. */
export type EtatNoeud = 'validee' | 'en_cours' | 'planifiee' | 'ajournee' | 'disponible' | 'verrouillee';

export interface Contexte {
  progression: Record<string, EntreeProgression>;
  ues: Record<string, UE>;
}

const statut = (ctx: Contexte, code: string): Statut => ctx.progression[code]?.statut ?? 'not_selected';
export const estValidee = (ctx: Contexte, code: string) => estStatutValide(statut(ctx, code));
export const ectsUE = (ctx: Contexte, code: string): number => ctx.ues[code]?.ects ?? 0;

/** Groupes de prérequis de l'UE, limités aux UE connues du catalogue. */
export const groupesPrerequis = (ctx: Contexte, code: string): string[][] =>
  (ctx.ues[code]?.prerequisGroupes ?? []).map(g => g.filter(p => ctx.ues[p])).filter(g => g.length > 0);

/** Toutes les UE citées comme prérequis (pour tracer les liens). */
export const prerequisCites = (ctx: Contexte, code: string): string[] => [...new Set(groupesPrerequis(ctx, code).flat())];

/** Groupes de prérequis dont aucune UE n'est validée. */
export const prerequisManquants = (ctx: Contexte, code: string): string[][] =>
  groupesPrerequis(ctx, code).filter(g => !g.some(p => estValidee(ctx, p)));

export const libellePrerequis = (g: string[]): string => g.join(' ou ');

export function etatNoeud(ctx: Contexte, code: string): EtatNoeud {
  switch (statut(ctx, code)) {
    case 'completed':
    case 'exempted':
      return 'validee';
    case 'failed':
      return 'ajournee';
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
  /** Plus rien à y valider : groupe complet, choix parent satisfait, ou domaine qui ne peut plus compter. */
  clos: boolean;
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
    if (estStatutValide(s)) valides += ectsUE(ctx, c);
    else if (s === 'in_progress') enCours += ectsUE(ctx, c);
  }
  return { valides, enCours };
}

/** Un choix satisfait clôt tous ses sous-groupes. */
const clore = (e: EvaluationGroupe): EvaluationGroupe => ({ ...e, clos: true, sousGroupes: e.sousGroupes?.map(clore) });

/** Avancement d'un choix « N UE dans au moins M domaines ». */
function evaluerParDomaines(ctx: Contexte, g: GroupeProgramme, regle: { ues: number; domaines: number }): EvaluationGroupe {
  const requis = g.ects ?? 0;
  const parUE = requis / regle.ues;
  const domaines = (g.sousGroupes ?? []).map(s => ({ s, ...ectsParStatut(ctx, uesGroupe(s)) }));
  // Chaque domaine encore manquant réserve une UE : 4 UE prises dans 2 domaines ne comptent que pour 3.
  const compter = (ects: number[]) => {
    const manquants = Math.max(0, regle.domaines - ects.filter(n => n > 0).length);
    const plafond = requis - manquants * parUE;
    return { plafond, total: Math.min(plafond, somme(ects)) };
  };
  const { plafond, total: valides } = compter(domaines.map(d => d.valides));
  const avecEnCours = compter(domaines.map(d => d.valides + d.enCours)).total;
  const complet = valides >= requis;
  const sousGroupes = domaines.map(({ s, valides: v, enCours: e }): EvaluationGroupe => {
    const attendu = Math.max(parUE, v);
    return {
      groupe: s, requis: attendu, valides: v, enCours: Math.min(attendu - v, e), complet: v >= parUE,
      clos: complet || (v > 0 && valides >= plafond),
    };
  });
  return { groupe: g, requis, valides, enCours: avecEnCours - valides, complet, clos: complet, sousGroupes };
}

export function evaluerGroupe(ctx: Contexte, g: GroupeProgramme): EvaluationGroupe {
  if (g.regle) return evaluerParDomaines(ctx, g, g.regle);
  if (g.sousGroupes?.length) {
    const sousGroupes = g.sousGroupes.map(s => evaluerGroupe(ctx, s));
    const requis = g.ects ?? somme(sousGroupes.map(s => s.requis));
    const valides = Math.min(requis, somme(sousGroupes.map(s => s.valides)));
    const enCours = Math.min(requis - valides, somme(sousGroupes.map(s => s.enCours)));
    const complet = valides >= requis;
    return { groupe: g, requis, valides, enCours, complet, clos: complet, sousGroupes: complet ? sousGroupes.map(clore) : sousGroupes };
  }
  const codes = g.ues ?? [];
  const { valides: v, enCours: e } = ectsParStatut(ctx, codes);
  if (g.type === 'obligatoire') {
    const requis = somme(codes.map(c => ectsUE(ctx, c)));
    const complet = codes.every(c => estValidee(ctx, c));
    return { groupe: g, requis, valides: v, enCours: e, complet, clos: complet };
  }
  // Choix : sans ECTS indiqués, on considère qu'une UE suffit.
  const requis = g.ects ?? Math.min(...codes.map(c => ectsUE(ctx, c)).filter(n => n > 0), Infinity);
  const r = Number.isFinite(requis) ? requis : 0;
  const valides = Math.min(r, v);
  return { groupe: g, requis: r, valides, enCours: Math.min(r - valides, e), complet: valides >= r, clos: valides >= r };
}

const uesGroupe = (g: GroupeProgramme): string[] => [...(g.ues ?? []), ...(g.sousGroupes ?? []).flatMap(uesGroupe)];
export const uesAlternative = (a: AlternativeProgramme, codeDiplome?: string): string[] => groupesAlternative(a, codeDiplome).flatMap(uesGroupe);

/**
 * Évalue un diplôme. `choix` associe à chaque segment à alternatives (« annee/segment ») l'index
 * de l'alternative suivie ; à défaut, on retient l'alternative la plus avancée.
 */
export function evaluerDiplome(ctx: Contexte, diplome: Diplome, choix: Record<string, number> = {}): EvaluationDiplome {
  const ues: string[] = [];
  const annees = diplome.annees.map((annee, ia): EvaluationAnnee => {
    const segments = annee.segments.map((segment, is): EvaluationSegment => {
      const cle = `${ia}/${is}`;
      const evaluations = segment.alternatives.map(a => groupesAlternative(a, diplome.code).map(g => evaluerGroupe(ctx, g)));
      const explicite = choix[cle] !== undefined && choix[cle] < segment.alternatives.length;
      let choisie = explicite ? choix[cle] : 0;
      if (!explicite) {
        const avancement = evaluations.map(gs => somme(gs.map(g => g.valides + g.enCours / 2)));
        choisie = avancement.indexOf(Math.max(...avancement));
      }
      const groupes = evaluations[choisie] ?? [];
      ues.push(...uesAlternative(segment.alternatives[choisie] ?? { libelle: '', groupes: [] }, diplome.code));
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

/** Pour chaque UE, les UE obligatoires du programme, non validées, dont elle est un prérequis. */
export function utilePour(ctx: Contexte, ev: EvaluationDiplome): Map<string, string[]> {
  const r = new Map<string, string[]>();
  const groupes = ev.annees.flatMap(a => a.segments.flatMap(s => s.groupes));
  for (const code of new Set(groupes.filter(g => g.groupe.type === 'obligatoire').flatMap(g => g.groupe.ues ?? []))) {
    if (estValidee(ctx, code)) continue;
    for (const p of prerequisCites(ctx, code)) r.set(p, [...(r.get(p) ?? []), code]);
  }
  return r;
}

/** UE du programme que l'on peut commencer maintenant (prérequis validés, non suivies). */
export function prochainesUEs(ctx: Contexte, ev: EvaluationDiplome, limite = 6): string[] {
  const resultat: string[] = [];
  for (const annee of ev.annees) {
    for (const segment of annee.segments) {
      for (const g of segment.groupes) {
        if (g.complet) continue;
        const candidates = g.sousGroupes ? g.sousGroupes.filter(s => !s.clos).flatMap(s => s.groupe.ues ?? []) : g.groupe.ues ?? [];
        for (const code of candidates) {
          if (etatNoeud(ctx, code) === 'disponible' && !resultat.includes(code)) resultat.push(code);
          if (resultat.length >= limite) return resultat;
        }
      }
    }
  }
  return resultat;
}

// --------------------------------------------------------------------------- compétences

export type RangCompetence = 'decouverte' | 'pratique' | 'maitrise' | 'expertise';

export interface Competence {
  nom: string;
  validees: string[];
  enCours: string[];
  /** ECTS validés sur cette thématique. */
  ects: number;
  rang: RangCompetence | null;
}

export const LIBELLES_RANG: Record<RangCompetence, string> = {
  decouverte: 'Découverte',
  pratique: 'Pratique',
  maitrise: 'Maîtrise',
  expertise: 'Expertise',
};

const rang = (ects: number): RangCompetence | null =>
  ects >= 24 ? 'expertise' : ects >= 12 ? 'maitrise' : ects >= 6 ? 'pratique' : ects > 0 ? 'decouverte' : null;

/** Compétences (thématiques des UE) acquises ou en cours, de la plus avancée à la moins avancée. */
export function competences(ctx: Contexte): Competence[] {
  const parNom = new Map<string, Competence>();
  for (const e of Object.values(ctx.progression)) {
    const valide = estStatutValide(e.statut);
    if (!valide && e.statut !== 'in_progress') continue;
    for (const nom of ctx.ues[e.code]?.thematiques ?? []) {
      const c = parNom.get(nom) ?? { nom, validees: [], enCours: [], ects: 0, rang: null };
      if (valide) {
        c.validees.push(e.code);
        c.ects += ectsUE(ctx, e.code) || 3;
      } else c.enCours.push(e.code);
      parNom.set(nom, c);
    }
  }
  return [...parNom.values()]
    .map(c => ({ ...c, rang: rang(c.ects) }))
    .sort((a, b) => b.ects - a.ects || b.enCours.length - a.enCours.length || a.nom.localeCompare(b.nom));
}
