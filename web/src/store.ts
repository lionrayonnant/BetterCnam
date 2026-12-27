import { useEffect, useState } from 'react';
import { api, ErreurApi, type ChampsUE } from './api';
import type { ChangementCatalogue } from './domain/changements';
import type { DetailsUE, Diplome, EntreeProgression, Etat, Evenement, Offre, Profil, UE } from './types';

// --------------------------------------------------------------------------- catalogue

export interface Catalogue {
  ues: Record<string, UE>;
  diplomes: Record<string, Diplome>;
  genereLe?: string;
}

const lireJson = async <T,>(fichier: string): Promise<T | null> => {
  const r = await fetch(`data/${fichier}`);
  if (!r.ok || !r.headers.get('content-type')?.includes('json')) return null;
  return (await r.json()) as T;
};

export function useCatalogue() {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      lireJson<{ generatedAt?: string; ues?: Record<string, UE> }>('ues.json'),
      lireJson<{ diplomes?: Record<string, Diplome> }>('diplomes.json'),
    ])
      .then(([ues, diplomes]) => {
        if (!ues?.ues) throw new Error('Catalogue des UE introuvable');
        setCatalogue({ ues: ues.ues, diplomes: diplomes?.diplomes ?? {}, genereLe: ues.generatedAt });
      })
      .catch(e => setErreur(e instanceof Error ? e.message : String(e)));
  }, []);

  return { catalogue, erreur };
}

/** Fichier du catalogue chargé au premier besoin, puis gardé en mémoire (un échec est retenté à la demande suivante). */
const ressource = <T,>(fichier: string, cle: string, vide: T): (() => Promise<T>) => {
  let cache: Promise<T> | null = null;
  return () => (cache ??= lireJson<Record<string, T>>(fichier)
    .then(d => d?.[cle] ?? vide)
    .catch(e => {
      cache = null;
      throw e;
    }));
};

/** Textes détaillés des UE (prérequis, objectifs, compétences). */
export const chargerDetails = ressource<Record<string, DetailsUE>>('ues-details.json', 'ues', {});
/** Ouvertures des UE par centre et semestre, pour le planificateur. */
export const chargerOffres = ressource<Record<string, Offre[]>>('offres.json', 'offres', {});
/** Historique des changements du catalogue (absent avant la première mise à jour). */
export const chargerChangements = ressource<ChangementCatalogue[]>('changements.json', 'historique', []);

/** Contenu d'une ressource ; null tant qu'elle n'est pas chargée. */
export function useRessource<T>(charger: () => Promise<T>): T | null {
  const [contenu, setContenu] = useState<T | null>(null);
  useEffect(() => {
    let actif = true;
    charger().then(c => actif && setContenu(c), () => { /* reste à null */ });
    return () => {
      actif = false;
    };
  }, [charger]);
  return contenu;
}

// --------------------------------------------------------------------------- ancienne version

const ANCIENNE_CLE = 'cnam_progression';

/** Progression de l'ancienne version (localStorage) pas encore migrée vers le serveur. */
export const lireAnciennesDonnees = (): Record<string, EntreeProgression> | null => {
  try {
    const brut = localStorage.getItem(ANCIENNE_CLE);
    const donnees = brut ? (JSON.parse(brut) as Record<string, EntreeProgression>) : null;
    return donnees && Object.values(donnees).some(e => e.statut !== 'not_selected') ? donnees : null;
  } catch {
    return null;
  }
};

export const archiverAnciennesDonnees = (): void => {
  try {
    const brut = localStorage.getItem(ANCIENNE_CLE);
    if (brut) localStorage.setItem(`${ANCIENNE_CLE}_migre`, brut);
    localStorage.removeItem(ANCIENNE_CLE);
  } catch {
    /* rien à faire */
  }
};

// --------------------------------------------------------------------------- données utilisateur

const DELAI_TEXTE = 600;

/** État après modification d'une UE, tel que le serveur le calculera (événements compris). */
export function appliquerChamps(etat: Etat, { code, nom }: Pick<UE, 'code' | 'nom'>, champs: ChampsUE): Etat {
  const avant = etat.progression[code] as EntreeProgression | undefined;
  const apres = { code, statut: 'not_selected', ...avant, nom: avant?.nom || nom, ...champs } as EntreeProgression;
  for (const cle of ['note', 'commentaire', 'semestre'] as const) {
    if (apres[cle] === null || apres[cle] === undefined || apres[cle] === '') delete apres[cle];
  }
  const evenements = [...etat.evenements];
  const journaliser = (type: Evenement['type'], donnees: Evenement['donnees']) =>
    evenements.push({ id: -evenements.length, type, code, donnees, creeLe: new Date().toISOString() });
  const de = avant?.statut ?? 'not_selected';
  if (apres.statut !== de) journaliser('statut', { de, vers: apres.statut });
  if (apres.note !== undefined && apres.note !== avant?.note) journaliser('note', { note: apres.note });
  return { ...etat, progression: { ...etat.progression, [code]: apres }, evenements };
}

/** Actions sur les données : créées une seule fois, leur identité ne change jamais. */
function creerActions(
  setEtat: React.Dispatch<React.SetStateAction<Etat | null>>,
  setErreur: (e: ErreurApi | null) => void,
  setEnvois: React.Dispatch<React.SetStateAction<number>>,
) {
  const enAttente = new Map<string, ChampsUE>();
  const minuteurs = new Map<string, ReturnType<typeof setTimeout>>();
  const modifier = (f: (etat: Etat) => Etat) => setEtat(e => e && f(e));
  const signaler = (e: unknown) => setErreur(e instanceof ErreurApi ? e : new ErreurApi(0, String(e)));

  const charger = async () => {
    try {
      setEtat(await api.etat());
      setErreur(null);
    } catch (e) {
      signaler(e);
    }
  };

  /** Signale l'échec d'un enregistrement et resynchronise l'état local avec le serveur. */
  const annuler = (e: unknown) => {
    signaler(e);
    charger();
  };

  const envoyer = async (code: string) => {
    const champs = enAttente.get(code);
    enAttente.delete(code);
    minuteurs.delete(code);
    if (!champs) return;
    setEnvois(n => n + 1);
    try {
      const { majLe } = await api.majUE(code, champs);
      modifier(e => ({ ...e, progression: { ...e.progression, [code]: { ...e.progression[code], majLe } } }));
    } catch (e) {
      annuler(e);
    } finally {
      setEnvois(n => n - 1);
    }
  };

  return {
    charger,

    /**
     * Met à jour une UE de façon optimiste. Les champs texte sont envoyés après une courte pause
     * de saisie ; les changements de statut et de note partent immédiatement.
     */
    majUE(ue: Pick<UE, 'code' | 'nom'>, champs: ChampsUE) {
      const { code, nom } = ue;
      modifier(e => appliquerChamps(e, ue, champs));
      enAttente.set(code, { nom, ...enAttente.get(code), ...champs });
      clearTimeout(minuteurs.get(code));
      const texteSeul = Object.keys(champs).every(c => c === 'commentaire' || c === 'semestre');
      if (texteSeul) minuteurs.set(code, setTimeout(() => envoyer(code), DELAI_TEXTE));
      else envoyer(code);
    },

    /** Envoie sans attendre les saisies en cours. */
    vider: () => [...enAttente.keys()].forEach(envoyer),

    async majProfil(valeurs: Partial<Profil>) {
      modifier(e => ({ ...e, profil: { ...e.profil, ...valeurs } }));
      try {
        const profil = await api.majProfil(valeurs);
        modifier(e => ({ ...e, profil }));
      } catch (e) {
        annuler(e);
      }
    },

    /** Enregistre des badges ; retourne ceux que le serveur ne connaissait pas. */
    async enregistrerBadges(ids: string[]): Promise<string[]> {
      try {
        const { nouveaux, badges } = await api.ajouterBadges(ids);
        modifier(e => ({ ...e, badges }));
        return nouveaux;
      } catch (e) {
        annuler(e);
        return [];
      }
    },

    async importer(donnees: unknown) {
      const r = await api.importer(donnees);
      await charger();
      return r;
    },

    async effacer() {
      await api.effacer();
      await charger();
    },
  };
}

export type Donnees = ReturnType<typeof creerActions>;

export function useDonnees() {
  const [etat, setEtat] = useState<Etat | null>(null);
  const [erreur, setErreur] = useState<ErreurApi | null>(null);
  const [envois, setEnvois] = useState(0);
  const [donnees] = useState(() => creerActions(setEtat, setErreur, setEnvois));

  useEffect(() => {
    donnees.charger();
    // Envoie les saisies en attente si l'onglet est fermé.
    window.addEventListener('pagehide', donnees.vider);
    return () => window.removeEventListener('pagehide', donnees.vider);
  }, [donnees]);

  return { etat, erreur, enregistrement: envois > 0, donnees };
}
