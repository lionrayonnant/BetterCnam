import { estStatutValide, type EntreeProgression, type Evenement, type Statut, type UE } from '../types';
import { groupesComplets, type EvaluationDiplome } from './arbre';
import { somme } from './stats';

// --------------------------------------------------------------------------- XP

export const XP_PAR_ECTS = 10;
export const XP_UE_COMMENCEE = 10;
export const XP_GROUPE_COMPLET = 50;
export const XP_ANNEE_COMPLETE = 150;
export const XP_DIPLOME_COMPLET = 500;
/** ECTS supposés quand le catalogue ne les connaît pas. */
const ECTS_PAR_DEFAUT = 3;

const bonusNote = (note?: number): number =>
  note === undefined ? 1 : note >= 16 ? 1.5 : note >= 14 ? 1.25 : 1;

export const xpUE = (ects: number | null | undefined, note?: number): number =>
  Math.round((ects || ECTS_PAR_DEFAUT) * XP_PAR_ECTS * bonusNote(note));

export interface DetailXP {
  total: number;
  ues: number;
  commencees: number;
  groupes: number;
  annees: number;
  diplomes: number;
}

const anneesCompletes = (ev: EvaluationDiplome) => ev.annees.filter(a => a.complet && a.requis > 0);

export function calculerXP(
  progression: Record<string, EntreeProgression>,
  ues: Record<string, UE>,
  evaluations: EvaluationDiplome[] = [],
): DetailXP {
  const entrees = Object.values(progression);
  const detail = {
    ues: somme(entrees.filter(e => estStatutValide(e.statut)).map(e => xpUE(ues[e.code]?.ects, e.statut === 'completed' ? e.note : undefined))),
    commencees: entrees.filter(e => e.statut === 'completed' || e.statut === 'in_progress').length * XP_UE_COMMENCEE,
    groupes: evaluations.flatMap(groupesComplets).length * XP_GROUPE_COMPLET,
    annees: evaluations.flatMap(anneesCompletes).length * XP_ANNEE_COMPLETE,
    diplomes: evaluations.filter(ev => ev.complet).length * XP_DIPLOME_COMPLET,
  };
  return { ...detail, total: somme(Object.values(detail)) };
}

// --------------------------------------------------------------------------- niveaux

/** XP cumulée nécessaire pour atteindre le niveau n (niveau 1 = 0 XP). */
export const seuilNiveau = (n: number): number => (n <= 1 ? 0 : Math.round(100 * Math.pow(n - 1, 1.5)));

const TITRES: [number, string][] = [
  [1, 'Curieux·se'],
  [3, 'Auditeur·rice'],
  [5, 'Apprenti·e'],
  [8, 'Bachelier·ère'],
  [11, 'Licencié·e'],
  [15, 'Maître ès arts et métiers'],
  [20, 'Ingénieur·e'],
  [25, 'Docteur·e'],
  [30, 'Grand·e maître du Cnam'],
];

export const titreNiveau = (n: number): string => [...TITRES].reverse().find(([min]) => n >= min)?.[1] ?? TITRES[0][1];

export interface Niveau {
  niveau: number;
  titre: string;
  xp: number;
  /** XP au début du niveau courant et au début du suivant. */
  debut: number;
  suivant: number;
  /** Avancement dans le niveau courant, entre 0 et 1. */
  avancement: number;
}

export function niveauPourXP(xp: number): Niveau {
  let n = 1;
  while (xp >= seuilNiveau(n + 1)) n++;
  const debut = seuilNiveau(n);
  const suivant = seuilNiveau(n + 1);
  return { niveau: n, titre: titreNiveau(n), xp, debut, suivant, avancement: (xp - debut) / (suivant - debut) };
}

// --------------------------------------------------------------------------- régularité

const JOUR = 86_400_000;

/** Lundi (UTC) de la semaine contenant la date, en millisecondes. */
const debutSemaine = (date: Date): number => {
  const jour = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return jour - ((date.getUTCDay() + 6) % 7) * JOUR;
};

const estActivite = (e: Evenement) => (e.type === 'statut' || e.type === 'note') && !e.donnees?.importe;

/**
 * Nombre de semaines consécutives avec au moins une activité (changement de statut ou note),
 * en partant de la semaine courante — ou de la précédente si rien n'a encore été fait cette semaine.
 */
export function serieSemaines(evenements: Evenement[], maintenant = new Date()): { actuelle: number; record: number } {
  const semaines = new Set(evenements.filter(estActivite).map(e => debutSemaine(new Date(e.creeLe))));
  if (semaines.size === 0) return { actuelle: 0, record: 0 };

  const triees = [...semaines].sort((a, b) => a - b);
  let record = 1;
  let courant = 1;
  for (let i = 1; i < triees.length; i++) {
    courant = triees[i] - triees[i - 1] === 7 * JOUR ? courant + 1 : 1;
    record = Math.max(record, courant);
  }

  let semaine = debutSemaine(maintenant);
  if (!semaines.has(semaine)) semaine -= 7 * JOUR;
  let actuelle = 0;
  for (; semaines.has(semaine); semaine -= 7 * JOUR) actuelle++;
  return { actuelle, record };
}

// --------------------------------------------------------------------------- badges

export interface ContexteBadges {
  progression: Record<string, EntreeProgression>;
  ues: Record<string, UE>;
  evenements: Evenement[];
  evaluations: EvaluationDiplome[];
  diplomesVises: string[];
  maintenant?: Date;
}

export interface Badge {
  id: string;
  nom: string;
  description: string;
  icone: string;
  /** Le badge est obtenu quand valeur ≥ objectif. */
  objectif: number;
  valeur: (ctx: ContexteBadges) => number;
}

const entrees = (ctx: ContexteBadges, ...statuts: Statut[]) => Object.values(ctx.progression).filter(e => statuts.includes(e.statut));
const terminees = (ctx: ContexteBadges) => entrees(ctx, 'completed', 'exempted');
const notes = (ctx: ContexteBadges) => terminees(ctx).map(e => e.note).filter(n => typeof n === 'number');
const ectsValides = (ctx: ContexteBadges) => somme(terminees(ctx).map(e => ctx.ues[e.code]?.ects ?? 0));

export const BADGES: Badge[] = [
  { id: 'objectif', nom: 'Cap fixé', icone: '🎯', description: 'Choisir un diplôme à préparer',
    objectif: 1, valeur: ctx => ctx.diplomesVises.length },
  { id: 'premier-pas', nom: 'Premier pas', icone: '👣', description: 'Commencer une UE',
    objectif: 1, valeur: ctx => entrees(ctx, 'in_progress', 'completed').length },
  { id: 'premiere-ue', nom: 'Première victoire', icone: '🏅', description: 'Valider une première UE',
    objectif: 1, valeur: ctx => terminees(ctx).length },
  { id: 'ects-30', nom: 'Semestre en poche', icone: '🥉', description: 'Valider 30 ECTS', objectif: 30, valeur: ectsValides },
  { id: 'ects-60', nom: 'Année en poche', icone: '🥈', description: 'Valider 60 ECTS', objectif: 60, valeur: ectsValides },
  { id: 'ects-120', nom: 'Bac+2 en vue', icone: '🥇', description: 'Valider 120 ECTS', objectif: 120, valeur: ectsValides },
  { id: 'ects-180', nom: 'Niveau licence', icone: '🏆', description: 'Valider 180 ECTS', objectif: 180, valeur: ectsValides },
  { id: 'marathon', nom: 'Marathonien·ne', icone: '🏃', description: 'Valider 10 UE',
    objectif: 10, valeur: ctx => terminees(ctx).length },
  { id: 'multitache', nom: 'Multitâche', icone: '🤹', description: 'Suivre 3 UE en même temps',
    objectif: 3, valeur: ctx => entrees(ctx, 'in_progress').length },
  { id: 'touche-a-tout', nom: 'Touche-à-tout', icone: '🧭', description: 'Valider des UE dans 5 domaines différents',
    objectif: 5, valeur: ctx => new Set(terminees(ctx).map(e => e.code.slice(0, 3))).size },
  { id: 'bloc', nom: 'Bloc maîtrisé', icone: '🧱', description: "Compléter un bloc d'un diplôme visé",
    objectif: 1, valeur: ctx => ctx.evaluations.flatMap(groupesComplets).length },
  { id: 'annee', nom: 'Année bouclée', icone: '📅', description: "Compléter une année d'un diplôme visé",
    objectif: 1, valeur: ctx => ctx.evaluations.flatMap(anneesCompletes).length },
  { id: 'diplome', nom: 'Diplômé·e', icone: '🎓', description: 'Compléter un diplôme visé',
    objectif: 1, valeur: ctx => ctx.evaluations.filter(ev => ev.complet).length },
  { id: 'mention', nom: 'Mention bien', icone: '⭐', description: 'Avoir 14 de moyenne sur au moins 3 notes',
    objectif: 1, valeur: ctx => {
      const n = notes(ctx);
      return n.length >= 3 && somme(n) / n.length >= 14 ? 1 : 0;
    } },
  { id: 'excellence', nom: 'Excellence', icone: '💎', description: 'Obtenir 5 notes de 16 ou plus',
    objectif: 5, valeur: ctx => notes(ctx).filter(n => n >= 16).length },
  { id: 'parfait', nom: 'Sans faute', icone: '💯', description: 'Obtenir un 20/20',
    objectif: 1, valeur: ctx => notes(ctx).filter(n => n >= 20).length },
  { id: 'stratege', nom: 'Stratège', icone: '🗺️', description: 'Planifier 4 UE sur des semestres',
    objectif: 4, valeur: ctx => entrees(ctx, 'to_do').filter(e => e.semestre).length },
  { id: 'regulier', nom: 'Régulier·ère', icone: '🔥', description: "4 semaines d'activité consécutives",
    objectif: 4, valeur: ctx => serieSemaines(ctx.evenements, ctx.maintenant).record },
];

export const badgesObtenus = (ctx: ContexteBadges): string[] => BADGES.filter(b => b.valeur(ctx) >= b.objectif).map(b => b.id);
