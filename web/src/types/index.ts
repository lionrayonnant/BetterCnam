/** failed : ajournée (à repasser) ; exempted : dispensée (VAE, VES, équivalence), comptée comme validée sans note. */
export type Statut = 'not_selected' | 'to_do' | 'in_progress' | 'completed' | 'failed' | 'exempted';

/** Statuts qui valident l'UE (ECTS acquis, prérequis satisfaits). */
export const estStatutValide = (s: Statut | undefined): boolean => s === 'completed' || s === 'exempted';

/** UE du catalogue (data/ues.json, produit par CnamUEScrapper). */
export interface UE {
  code: string;
  nom: string;
  ects?: number | null;
  nature?: string;
  duree?: string;
  departement?: string;
  thematiques?: string[];
  /** Prérequis : chaque groupe est satisfait par l'une de ses UE (« NFA031 ou NFA001 »). */
  prerequisGroupes?: string[][];
  diplomes?: string[];
  incomplet?: boolean;
  /** UE retirée du catalogue Cnam, conservée pour le suivi (vueLe : dernier catalogue qui la contenait). */
  retiree?: boolean;
  vueLe?: string | null;
  /** UE ajoutée par l'utilisateur (profil.uesPerso). */
  perso?: boolean;
  url?: string;
}

/** UE définie par l'utilisateur : absente du catalogue, ou dont il complète les informations. */
export interface UEPerso {
  code: string;
  nom: string;
  ects?: number;
  departement?: string;
}

/** Ouverture d'une UE dans un centre (data/offres.json). */
export interface Offre {
  centre: string;
  /** S1S2 : ouverte chaque semestre ; annuel : sur toute l'année universitaire (de septembre à juin). */
  periode: 'S1' | 'S2' | 'S1S2' | 'annuel';
  modalites: string[];
}

/** Textes longs d'une UE, chargés à la demande (data/ues-details.json). */
export interface DetailsUE {
  prerequis?: string;
  objectifs?: string;
  competences?: string[];
}

export interface GroupeProgramme {
  type: 'obligatoire' | 'choix';
  libelle: string;
  ects?: number;
  ues?: string[];
  sousGroupes?: GroupeProgramme[];
  /** « 4 UE dans au moins 3 domaines » : les sous-groupes sont les domaines (voir domain/programme.ts). */
  regle?: { ues: number; domaines: number };
}

export interface AlternativeProgramme {
  libelle: string;
  groupes: GroupeProgramme[];
}

export interface Diplome {
  code: string;
  intitule: string;
  nature: string;
  ects: number | null;
  niveauEntree?: string;
  niveauSortie?: string;
  thematiques?: string[];
  modalitesEvaluation?: string;
  annees: { nom: string; segments: { alternatives: AlternativeProgramme[] }[] }[];
  url: string;
}

/** Suivi d'une UE par l'utilisateur (stocké côté serveur). */
export interface EntreeProgression {
  code: string;
  nom: string;
  statut: Statut;
  note?: number;
  commentaire?: string;
  semestre?: string;
  majLe?: string;
}

export interface Evenement {
  id: number;
  type: 'statut' | 'note' | 'badge' | 'import' | string;
  code: string | null;
  donnees: Record<string, unknown>;
  creeLe: string;
}

export interface Profil {
  /** Diplômes visés (codes Cnam). */
  diplomes?: string[];
  /** Parcours choisi pour chaque segment à alternatives : { diplome: { "annee/segment": indexAlternative } } */
  parcours?: Record<string, Record<string, number>>;
  /** Année d'entrée dans chaque diplôme (index) : les précédentes ne sont ni affichées ni comptées. */
  entrees?: Record<string, number>;
  theme?: 'auto' | 'clair' | 'sombre';
  planification?: PreferencesPlanification;
  /** Date (generatedAt) du dernier changement de catalogue dont l'utilisateur a pris connaissance. */
  catalogueVuLe?: string;
  /** « complete » affiche XP, niveaux et badges ; absent ou « discrete » : masqués (par défaut). */
  gamification?: 'complete' | 'discrete';
  /** UE personnalisées, par code. */
  uesPerso?: Record<string, UEPerso>;
  [cle: string]: unknown;
}

export interface PreferencesPlanification {
  /** Centre d'inscription (ex. « Paris »). Vide : tous les centres. */
  centre?: string;
  /** Plafond d'ECTS par semestre. */
  ectsMax?: number;
  /** Ne considérer que les formations à distance. */
  distanceSeulement?: boolean;
}

export interface Etat {
  progression: Record<string, EntreeProgression>;
  profil: Profil;
  badges: Record<string, string>;
  evenements: Evenement[];
}

export interface StatistiquesNotes {
  moyenne: number;
  mediane: number;
  meilleureNote: number;
  pireNote: number;
  nombreNotes: number;
  repartition: Record<string, number>;
}
