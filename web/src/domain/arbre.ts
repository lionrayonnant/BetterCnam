import { groupesAlternative } from './programme';
import { somme } from './stats';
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

const ETATS: Partial<Record<Statut, EtatNoeud>> = {
  completed: 'validee', exempted: 'validee', failed: 'ajournee', in_progress: 'en_cours', to_do: 'planifiee',
};

export const etatNoeud = (ctx: Contexte, code: string): EtatNoeud =>
  ETATS[statut(ctx, code)] ?? (prerequisManquants(ctx, code).length > 0 ? 'verrouillee' : 'disponible');

// --------------------------------------------------------------------------- évaluation d'un programme

export interface Avancement {
  /** ECTS à valider. */
  requis: number;
  /** ECTS validés qui comptent (plafonnés à `requis`). */
  valides: number;
  /** ECTS en cours qui comptent (plafonnés au reste à valider). */
  enCours: number;
  complet: boolean;
}

export interface EvaluationGroupe extends Avancement {
  groupe: GroupeProgramme;
  /** Plus rien à y valider : groupe complet, choix parent satisfait, ou domaine qui ne peut plus compter. */
  clos: boolean;
  sousGroupes?: EvaluationGroupe[];
}

export interface EvaluationSegment extends Avancement {
  cle: string;
  alternatives: AlternativeProgramme[];
  /** Index de l'alternative retenue (choix de l'utilisateur ou la plus avancée). */
  choisie: number;
  choixExplicite: boolean;
  groupes: EvaluationGroupe[];
}

export interface EvaluationAnnee extends Avancement {
  nom: string;
  segments: EvaluationSegment[];
}

export interface EvaluationDiplome extends Avancement {
  diplome: Diplome;
  annees: EvaluationAnnee[];
  pourcentage: number;
  /** UE du programme retenu (alternatives choisies), dans l'ordre du programme. */
  ues: string[];
}

/** Total de plusieurs parties, complet si elles le sont toutes. */
const cumuler = (parties: Avancement[]): Avancement => ({
  requis: somme(parties.map(p => p.requis)),
  valides: somme(parties.map(p => p.valides)),
  enCours: somme(parties.map(p => p.enCours)),
  complet: parties.every(p => p.complet),
});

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
  const connus = codes.map(c => ectsUE(ctx, c)).filter(n => n > 0);
  const requis = g.ects ?? (connus.length ? Math.min(...connus) : 0);
  const valides = Math.min(requis, v);
  const complet = valides >= requis;
  return { groupe: g, requis, valides, enCours: Math.min(requis - valides, e), complet, clos: complet };
}

const uesGroupe = (g: GroupeProgramme): string[] => [...(g.ues ?? []), ...(g.sousGroupes ?? []).flatMap(uesGroupe)];

/**
 * Évalue un diplôme. `choix` associe à chaque segment à alternatives (« annee/segment ») l'index
 * de l'alternative suivie ; à défaut, on retient l'alternative la plus avancée.
 * `entree` : index de la première année suivie ; les précédentes sont ignorées.
 */
export function evaluerDiplome(ctx: Contexte, diplome: Diplome, choix: Record<string, number> = {}, entree = 0): EvaluationDiplome {
  const evaluerSegment = (brut: AlternativeProgramme[], cle: string): EvaluationSegment => {
    // Entrée directe : la variante prévue pour ce cas s'impose, sans choix à faire.
    const directe = entree > 0 ? brut.find(a => /admis directement/i.test(a.libelle)) : undefined;
    const alternatives = directe ? [directe] : brut;
    const evaluations = alternatives.map(a => groupesAlternative(a, diplome.code).map(g => evaluerGroupe(ctx, g)));
    const choixExplicite = !directe && choix[cle] < alternatives.length;
    const avancement = evaluations.map(gs => somme(gs.map(g => g.valides + g.enCours / 2)));
    const choisie = choixExplicite ? choix[cle] : avancement.indexOf(Math.max(...avancement));
    const groupes = evaluations[choisie] ?? [];
    return { cle, alternatives, choisie, choixExplicite, groupes, ...cumuler(groupes) };
  };
  const annees = diplome.annees
    .map(({ nom, segments: bruts }, ia) => ({ nom, bruts, ia }))
    .slice(entree)
    .map(({ nom, bruts, ia }): EvaluationAnnee => {
      const segments = bruts.map((s, is) => evaluerSegment(s.alternatives, `${ia}/${is}`));
      return { nom, segments, ...cumuler(segments) };
    });
  const total = cumuler(annees);
  return {
    diplome,
    annees,
    ...total,
    complet: annees.length > 0 && total.complet,
    pourcentage: total.requis > 0 ? Math.round((total.valides / total.requis) * 1000) / 10 : 0,
    ues: [...new Set(groupesRetenus(annees).flatMap(g => uesGroupe(g.groupe)))],
  };
}

const groupesRetenus = (annees: EvaluationAnnee[]): EvaluationGroupe[] => annees.flatMap(a => a.segments.flatMap(s => s.groupes));

/** Groupes complets (feuilles et groupes composés) : sert aux bonus et aux badges. */
export const groupesComplets = (ev: EvaluationDiplome): EvaluationGroupe[] =>
  groupesRetenus(ev.annees).filter(g => g.complet && g.requis > 0);

/** Pour chaque UE, les UE obligatoires du programme, non validées, dont elle est un prérequis. */
export function utilePour(ctx: Contexte, ev: EvaluationDiplome): Map<string, string[]> {
  const r = new Map<string, string[]>();
  for (const code of new Set(groupesRetenus(ev.annees).filter(g => g.groupe.type === 'obligatoire').flatMap(g => g.groupe.ues ?? []))) {
    if (estValidee(ctx, code)) continue;
    for (const p of prerequisCites(ctx, code)) r.set(p, [...(r.get(p) ?? []), code]);
  }
  return r;
}
